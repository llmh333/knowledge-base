---
title: "LocalDate, LocalDateTime, ZonedDateTime, Instant, Duration"
sidebar_label: API java.time
description: Chọn đúng kiểu trong java.time, LocalDateTime không phải một thời điểm, Instant và ZonedDateTime, giờ mùa hè, Duration và Period, Clock để test, lưu thời gian vào database thế nào.
tags: [date-time, interview]
---

## Câu hỏi phỏng vấn thường gặp

- `LocalDateTime`, `ZonedDateTime` và `Instant` khác nhau thế nào? Khi nào dùng cái nào?
- Lưu thời gian vào database như thế nào cho đúng với người dùng ở nhiều múi giờ?
- `Duration` và `Period` khác nhau thế nào?
- Làm sao test được code có dùng `LocalDate.now()`?

## Chọn đúng kiểu

| Kiểu | Chứa | Ví dụ dùng |
|---|---|---|
| `LocalDate` | Ngày: `2026-12-25` | Ngày sinh, ngày lễ, hạn nộp theo ngày |
| `LocalTime` | Giờ: `09:30` | Giờ mở cửa hằng ngày |
| `LocalDateTime` | Ngày + giờ, **không có múi giờ** | Lịch hẹn "9 giờ sáng 25/12" theo giờ địa phương |
| `ZonedDateTime` | Ngày + giờ + **múi giờ** (`Asia/Ho_Chi_Minh`), xử lý giờ mùa hè | Lịch họp giữa nhiều quốc gia, hiển thị cho người dùng |
| `OffsetDateTime` | Ngày + giờ + **độ lệch** cố định (`+07:00`) | Trao đổi qua API, lưu vào database |
| `Instant` | **Một thời điểm tuyệt đối** trên dòng thời gian (UTC) | Thời điểm tạo bản ghi, log, token hết hạn |
| `Duration` | Khoảng thời gian theo **giây và nano giây** | Timeout 30 giây, thời gian xử lý |
| `Period` | Khoảng thời gian theo **năm, tháng, ngày** | Hợp đồng 1 năm, tuổi |

### LocalDateTime không phải một thời điểm

`LocalDateTime` "2026-12-25 09:00" **không xác định** một thời điểm cụ thể: 9 giờ sáng ở Hà Nội và 9 giờ sáng ở London cách nhau 7 tiếng. Chỉ khi gắn thêm múi giờ (`atZone`) hoặc độ lệch (`atOffset`), nó mới trở thành một thời điểm.

```mermaid
flowchart LR
  L["LocalDateTime<br/>2026-12-25T09:00"] -- "atZone(Asia/Ho_Chi_Minh)" --> Z["ZonedDateTime<br/>2026-12-25T09:00+07:00"]
  Z -- "toInstant()" --> I["Instant<br/>2026-12-25T02:00:00Z"]
  I -- "atZone(Europe/London)" --> Z2["ZonedDateTime<br/>2026-12-25T02:00Z[Europe/London]"]
```

`ZoneId` (`Asia/Ho_Chi_Minh`) khác `ZoneOffset` (`+07:00`): `ZoneId` là một **vùng** có quy tắc thay đổi theo thời gian (giờ mùa hè, các lần đổi múi giờ trong lịch sử), còn `ZoneOffset` chỉ là một độ lệch cố định.

## Ví dụ

```java title="JavaTimeDemo.java"
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.Month;
import java.time.Period;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;

public class JavaTimeDemo {
    public static void main(String[] args) {
        // Immutable: plusDays trả về object MỚI
        LocalDate christmas = LocalDate.of(2026, Month.DECEMBER, 25);
        LocalDate nextWeek = christmas.plusDays(7);
        System.out.println(christmas + " → " + nextWeek + ", " + christmas.getDayOfWeek()); // bản gốc không đổi

        // Cộng tháng ở cuối tháng: tự lùi về ngày cuối hợp lệ
        System.out.println(LocalDate.of(2026, 1, 31).plusMonths(1));                       // 2026-02-28

        // TemporalAdjusters: ngày cuối tháng, thứ Hai tuần sau...
        System.out.println(christmas.with(TemporalAdjusters.lastDayOfMonth()) + " "
                + christmas.with(TemporalAdjusters.next(DayOfWeek.MONDAY)));

        // Một thời điểm, nhiều múi giờ
        ZonedDateTime hanoi = LocalDateTime.of(2026, 12, 25, 9, 0).atZone(ZoneId.of("Asia/Ho_Chi_Minh"));
        Instant instant = hanoi.toInstant();
        System.out.println(hanoi + " = " + instant + " = " + instant.atZone(ZoneId.of("America/New_York")));

        // Giờ mùa hè: ở New York ngày 8/3/2026 không có 02:30, đồng hồ nhảy từ 02:00 lên 03:00
        ZonedDateTime gap = LocalDateTime.of(2026, 3, 8, 2, 30).atZone(ZoneId.of("America/New_York"));
        System.out.println("02:30 không tồn tại, Java chuyển thành " + gap.toLocalTime());
        ZonedDateTime before = ZonedDateTime.of(2026, 3, 7, 12, 0, 0, 0, ZoneId.of("America/New_York"));
        System.out.println("cộng 1 ngày lịch:  " + before.plusDays(1).toLocalTime());               // 12:00
        System.out.println("cộng 24 giờ thực:  " + before.plus(Duration.ofHours(24)).toLocalTime()); // 13:00

        // Duration và Period
        Duration processing = Duration.between(LocalTime.of(9, 0), LocalTime.of(10, 45, 30));
        System.out.println(processing + " = " + processing.toMinutes() + " phút");               // PT1H45M30S
        Period age = Period.between(LocalDate.of(2000, 5, 20), christmas);
        System.out.println("tuổi: " + age.getYears() + " năm " + age.getMonths() + " tháng");
        System.out.println("còn " + ChronoUnit.DAYS.between(LocalDate.of(2026, 12, 1), christmas) + " ngày tới Giáng sinh");

        // Clock: "đóng băng" thời gian để test
        Clock fixed = Clock.fixed(Instant.parse("2026-12-25T02:00:00Z"), ZoneId.of("Asia/Ho_Chi_Minh"));
        System.out.println("now() theo clock cố định: " + LocalDateTime.now(fixed));            // luôn 2026-12-25T09:00
        System.out.println("đã hết hạn? " + isExpired(Instant.parse("2026-12-25T01:00:00Z"), fixed)); // true
    }

    // Truyền Clock vào thay vì gọi Instant.now() trực tiếp, để test được
    static boolean isExpired(Instant expiresAt, Clock clock) {
        return Instant.now(clock).isAfter(expiresAt);
    }
}
```

## Giờ mùa hè (DST)

Nhiều nước (Mỹ, châu Âu) chỉnh đồng hồ hai lần mỗi năm. Việt Nam không có giờ mùa hè nên dễ bỏ qua, nhưng hệ thống có người dùng quốc tế phải tính tới:

- Ngày **chuyển sang giờ mùa hè** chỉ có 23 tiếng: một khoảng giờ **không tồn tại** (2:30 sáng ở New York ngày 8/3/2026). `ZonedDateTime` tự dời giờ đó lên sau.
- Ngày **kết thúc giờ mùa hè** có 25 tiếng: một khoảng giờ **xuất hiện hai lần**.
- `plusDays(1)` giữ nguyên **giờ trên đồng hồ**, còn `plus(Duration.ofHours(24))` cộng đúng **24 tiếng thực**. Hai kết quả khác nhau vào ngày đổi giờ.

`LocalDateTime` không biết gì về những điều này, nên tính toán khoảng thời gian bằng `LocalDateTime` có thể sai một tiếng.

## Duration và Period

| | `Duration` | `Period` |
|---|---|---|
| Đơn vị | Giây, nano giây | Năm, tháng, ngày |
| Dùng với | `Instant`, `LocalTime`, `LocalDateTime` | `LocalDate` |
| "1 ngày" | Đúng 24 giờ | Một ngày lịch (có thể 23 hoặc 25 giờ khi đổi giờ) |
| Ví dụ | `Duration.ofSeconds(30)`, in ra `PT30S` | `Period.ofMonths(1)`, in ra `P1M` |

`ChronoUnit.DAYS.between(a, b)` cho tổng số ngày, còn `Period.between(a, b).getDays()` chỉ là **phần ngày lẻ** sau khi đã trừ năm và tháng (bẫy hay gặp).

## Lưu thời gian vào database

:::tip[Áp dụng thực tế]
- **Thời điểm xảy ra sự kiện** (tạo đơn, thanh toán, đăng nhập): lưu dưới dạng **`Instant`** (UTC). Cột kiểu `TIMESTAMP WITH TIME ZONE` (PostgreSQL `timestamptz`), hoặc `TIMESTAMP`/`DATETIME` với quy ước luôn lưu UTC. Chỉ chuyển sang múi giờ của người dùng khi **hiển thị**.
- **Ngày không gắn với múi giờ** (ngày sinh, ngày lễ): dùng `LocalDate` và cột `DATE`.
- **Lịch hẹn trong tương lai theo giờ địa phương** ("họp 9 giờ sáng hằng tuần ở văn phòng New York"): lưu `LocalDateTime` **kèm** `ZoneId`, vì quy tắc múi giờ có thể thay đổi trước ngày đó.
- Đặt múi giờ của JVM và database server thống nhất (thường là UTC), ví dụ bằng `-Duser.timezone=UTC` và `spring.jpa.properties.hibernate.jdbc.time_zone=UTC`.
- Trong API JSON, trao đổi thời gian theo chuẩn **ISO-8601 có độ lệch**: `"2026-12-25T09:00:00+07:00"` hoặc `"2026-12-25T02:00:00Z"`.
:::

## Clock: viết code test được

Gọi trực tiếp `LocalDate.now()` khiến code **phụ thuộc thời gian thực**: không thể viết test "đơn hàng quá 30 ngày thì hết hạn" mà không chờ 30 ngày. Hãy **truyền một `Clock`** vào (trong Spring, khai báo một bean `Clock`), và gọi `LocalDate.now(clock)`. Khi chạy thật dùng `Clock.systemUTC()`, khi test dùng `Clock.fixed(...)`.

## Tự kiểm tra

<details>
<summary>Server ở Singapore, người dùng ở Việt Nam đặt hàng lúc 23:30 ngày 31/12 giờ Việt Nam. Lưu LocalDateTime.now() trên server thì báo cáo doanh thu năm có thể sai thế nào?</summary>

Singapore là UTC+8, nhanh hơn Việt Nam 1 tiếng, nên server lưu "00:30 ngày 1/1" của năm sau. Đơn hàng bị tính vào năm sau. Cách đúng: lưu `Instant`, và khi làm báo cáo thì chuyển sang múi giờ nghiệp vụ (`Asia/Ho_Chi_Minh`) rồi mới cắt theo ngày.
</details>

<details>
<summary>Period.between(2026-01-15, 2026-03-20).getDays() trả về bao nhiêu?</summary>

5. `Period` là "2 tháng 5 ngày", và `getDays()` chỉ trả về phần ngày lẻ. Muốn tổng số ngày (64) thì dùng `ChronoUnit.DAYS.between(...)`.
</details>

## Tóm tắt 30 giây

> `LocalDate`, `LocalTime`, `LocalDateTime` không có múi giờ, nên `LocalDateTime` không phải một thời điểm. `ZonedDateTime` có múi giờ và xử lý giờ mùa hè, `OffsetDateTime` có độ lệch cố định, `Instant` là thời điểm tuyệt đối theo UTC. `Duration` tính theo giây, `Period` tính theo năm, tháng, ngày. Mọi kiểu đều immutable. Lưu thời điểm sự kiện dưới dạng `Instant` UTC và chỉ đổi sang múi giờ của người dùng khi hiển thị. Truyền `Clock` vào để code test được.

## Nguồn tham khảo

- [Jenkov: Java LocalDate](https://jenkov.com/tutorials/java-date-time/localdate.html)
- [Jenkov: Java LocalDateTime](https://jenkov.com/tutorials/java-date-time/localdatetime.html)
- [Jenkov: Java ZonedDateTime](https://jenkov.com/tutorials/java-date-time/zoneddatetime.html)
- [Jenkov: Java Instant](https://jenkov.com/tutorials/java-date-time/instant.html)
- [Jenkov: Java Duration](https://jenkov.com/tutorials/java-date-time/duration.html)
