---
title: "Date, Calendar cũ và lý do có java.time"
sidebar_label: Date cũ và java.time
description: Những vấn đề của java.util.Date, Calendar, SimpleDateFormat, java.sql.Timestamp, vì sao Java 8 tạo ra java.time, và cách chuyển đổi giữa API cũ và mới.
tags: [date-time, interview]
---

## Câu hỏi phỏng vấn thường gặp

- `java.util.Date` có vấn đề gì? Tại sao Java 8 tạo ra `java.time`?
- `SimpleDateFormat` có thread-safe không?
- `Date` có lưu múi giờ không?

## Bản chất: Date chỉ là một con số

`java.util.Date` thực chất chỉ chứa **một số `long`**: số mili giây tính từ **1/1/1970 00:00:00 UTC** (gọi là epoch). Nó **không lưu múi giờ**. Cùng một object `Date`, nhưng `toString()` in ra giờ khác nhau tùy múi giờ mặc định của máy, và đó là nguồn gốc của rất nhiều nhầm lẫn.

## Các vấn đề của API cũ

| Vấn đề | Chi tiết |
|---|---|
| **Mutable** | `date.setTime(...)`, `calendar.add(...)` sửa trực tiếp object. Truyền `Date` cho method khác là có thể bị sửa mất. Không thread-safe |
| **Tháng bắt đầu từ 0** | Trong `Calendar`, tháng 1 là `0`, tháng 12 là `11`. `new GregorianCalendar(2026, 12, 25)` thực ra là **25/1/2027** |
| **Năm tính từ 1900** | Constructor (đã deprecated) `new Date(2026, 0, 1)` thực ra là năm **3926** |
| **Thứ trong tuần** | `Calendar.SUNDAY = 1`, và thứ đầu tuần thay đổi theo locale |
| **Tên gây hiểu lầm** | `Date` chứa cả ngày lẫn giờ, nhưng không có múi giờ. Không có kiểu nào chỉ là "ngày" hay chỉ là "giờ" |
| **`SimpleDateFormat` không thread-safe** | Dùng chung một object `static` giữa nhiều thread sẽ cho ra **kết quả sai** hoặc exception, một cách ngẫu nhiên |
| **`java.sql.Date`, `Timestamp`** | Kế thừa `java.util.Date` nhưng thay đổi ý nghĩa: `java.sql.Date` chỉ có ngày, `Timestamp` thêm nano giây. Vi phạm nguyên tắc thay thế của kế thừa (`timestamp.equals(date)` không đối xứng) |

```java title="LegacyDateDemo.java"
import java.text.ParseException;
import java.text.SimpleDateFormat;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Calendar;
import java.util.Date;
import java.util.GregorianCalendar;
import java.util.HashSet;
import java.util.Set;
import java.util.TimeZone;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

public class LegacyDateDemo {
    static final SimpleDateFormat SHARED = new SimpleDateFormat("yyyy-MM-dd");   // ❌ dùng chung giữa nhiều thread

    public static void main(String[] args) throws Exception {
        // Tháng bắt đầu từ 0
        Calendar cal = new GregorianCalendar(2026, 12, 25);
        SimpleDateFormat fmt = new SimpleDateFormat("dd/MM/yyyy");
        System.out.println("GregorianCalendar(2026, 12, 25) = " + fmt.format(cal.getTime())); // 25/01/2027

        // Mutable: method khác có thể sửa object của bạn
        Date deadline = new GregorianCalendar(2026, Calendar.DECEMBER, 31).getTime();
        extend(deadline);
        System.out.println("deadline bị sửa thành " + fmt.format(deadline));

        // Date không có múi giờ: cùng một con số, hiển thị khác nhau
        Date epoch = new Date(0);
        fmt.setTimeZone(TimeZone.getTimeZone("UTC"));
        System.out.println("epoch theo UTC:           " + fmt.format(epoch) + " " + epochTime(epoch, "UTC"));
        System.out.println("epoch theo Asia/Ho_Chi_Minh: " + epochTime(epoch, "Asia/Ho_Chi_Minh")); // 08:00: năm 1970 Sài Gòn dùng UTC+8

        // SimpleDateFormat dùng chung giữa nhiều thread: kết quả sai hoặc exception
        Set<String> errors = new HashSet<>();
        ExecutorService pool = Executors.newFixedThreadPool(8);
        for (int i = 0; i < 2000; i++) {
            pool.submit(() -> {
                try {
                    Date d = SHARED.parse("2026-12-25");
                    String back = SHARED.format(d);
                    if (!back.equals("2026-12-25")) synchronized (errors) { errors.add("sai: " + back); }
                } catch (ParseException | RuntimeException e) {
                    synchronized (errors) { errors.add(e.getClass().getSimpleName()); }
                }
            });
        }
        pool.shutdown();
        pool.awaitTermination(10, TimeUnit.SECONDS);
        System.out.println("SimpleDateFormat dùng chung có lỗi? " + !errors.isEmpty());

        // Chuyển đổi sang java.time
        Instant instant = deadline.toInstant();
        LocalDate date = instant.atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toLocalDate();
        Date back = Date.from(instant);
        System.out.println("sang java.time: " + date + ", quay lại Date bằng nhau? " + back.equals(deadline));
    }

    static void extend(Date d) {
        d.setTime(d.getTime() + 7L * 24 * 60 * 60 * 1000);   // "mượn" object để tính, vô tình sửa luôn bản gốc
    }

    static String epochTime(Date d, String zone) {
        SimpleDateFormat f = new SimpleDateFormat("HH:mm");
        f.setTimeZone(TimeZone.getTimeZone(zone));
        return f.format(d);
    }
}
```

## java.time (Java 8): làm lại từ đầu

`java.time` (JSR-310, dựa trên thư viện Joda-Time) sửa toàn bộ các vấn đề trên:

- **Immutable và thread-safe**: mọi method "sửa" đều trả về object **mới**. `DateTimeFormatter` dùng chung an toàn.
- **Tháng từ 1 tới 12**, và có enum `Month`, `DayOfWeek`.
- **Mỗi khái niệm một kiểu riêng**: chỉ ngày (`LocalDate`), chỉ giờ (`LocalTime`), ngày giờ không múi giờ (`LocalDateTime`), có múi giờ (`ZonedDateTime`), thời điểm tuyệt đối (`Instant`), khoảng thời gian (`Duration`, `Period`).
- **Tên method rõ ràng**: `plusDays`, `withDayOfMonth`, `isBefore`, `atZone`.

Chi tiết ở bài tiếp theo: [LocalDate, ZonedDateTime, Instant](./02-java-time-api.md).

## Chuyển đổi giữa API cũ và mới

Khi phải làm việc với thư viện cũ, chuyển đổi qua `Instant`:

| Từ | Sang | Cách |
|---|---|---|
| `java.util.Date` | `Instant` | `date.toInstant()` |
| `Instant` | `java.util.Date` | `Date.from(instant)` |
| `Calendar` | `ZonedDateTime` | `((GregorianCalendar) cal).toZonedDateTime()` |
| `java.sql.Date` | `LocalDate` | `sqlDate.toLocalDate()` |
| `java.sql.Timestamp` | `LocalDateTime` / `Instant` | `ts.toLocalDateTime()` / `ts.toInstant()` |
| `TimeZone` | `ZoneId` | `timeZone.toZoneId()` |

Từ JDBC 4.2, có thể đọc và ghi trực tiếp kiểu `java.time` mà không cần `java.sql.Date` hay `Timestamp`: `rs.getObject("created_at", LocalDateTime.class)`, `ps.setObject(1, localDate)`. Hibernate 5.2+ và Spring Data JPA cũng hỗ trợ sẵn.

:::caution[Bẫy phỏng vấn]
- **Không dùng `SimpleDateFormat` làm field `static`** dùng chung. Nếu bắt buộc phải dùng API cũ, tạo mới mỗi lần, hoặc dùng `ThreadLocal<SimpleDateFormat>`. Tốt nhất là chuyển sang `DateTimeFormatter`.
- **Code mới không dùng `Date`, `Calendar`, `SimpleDateFormat`**. Chỉ chuyển đổi ở ranh giới với thư viện cũ.
- In một `Date` ra log ở máy chủ có múi giờ UTC và máy dev ở UTC+7 sẽ thấy hai giờ khác nhau, dù cùng một thời điểm.
:::

## Tự kiểm tra

<details>
<summary>Tại sao một class có field Date và getter trả về chính field đó không thật sự immutable?</summary>

Vì `Date` mutable: bên ngoài lấy được object qua getter rồi gọi `setTime()` là thay đổi được trạng thái bên trong class. Phải copy khi nhận vào và khi trả ra (`new Date(d.getTime())`), hoặc tốt hơn là dùng `Instant`/`LocalDateTime` vốn immutable.
</details>

<details>
<summary>new Date(0) in ra ở máy đặt múi giờ Việt Nam thì hiện mấy giờ?</summary>

**08:00** ngày 1/1/1970, không phải 07:00 như nhiều người đoán. Giá trị bên trong là 0 (nửa đêm UTC), và `toString()` hiển thị theo múi giờ mặc định của máy. Múi giờ `Asia/Ho_Chi_Minh` có lịch sử thay đổi: năm 1970, Sài Gòn dùng giờ UTC+8, tới năm 1975 mới chuyển hẳn sang UTC+7. Java tra đúng lịch sử đó (demo ở trên cũng in ra 08:00). Đây là lý do nên dùng `ZoneId` thay cho một độ lệch cố định như `+07:00`.
</details>

## Tóm tắt 30 giây

> `java.util.Date` chỉ là số mili giây tính từ epoch UTC, không có múi giờ, nhưng hiển thị theo múi giờ của máy. API cũ có nhiều vấn đề: mutable và không thread-safe, tháng của `Calendar` bắt đầu từ 0, `SimpleDateFormat` không thread-safe, `java.sql.Date`/`Timestamp` kế thừa sai. Java 8 tạo ra `java.time`: immutable, thread-safe, tháng từ 1, mỗi khái niệm một kiểu riêng. Code mới chỉ dùng `java.time`, và chuyển đổi với API cũ qua `Instant`.

## Nguồn tham khảo

- [Jenkov: Java's java.util.Date](https://jenkov.com/tutorials/java-date-time/java-util-date.html)
- [Jenkov: Java's java.util.Calendar and GregorianCalendar](https://jenkov.com/tutorials/java-date-time/java-util-calendar.html)
- [Jenkov: Java's java.sql.Timestamp](https://jenkov.com/tutorials/java-date-time/java-sql-timestamp.html)
- [Jenkov: Java's java.util.TimeZone](https://jenkov.com/tutorials/java-date-time/java-util-timezone.html)
