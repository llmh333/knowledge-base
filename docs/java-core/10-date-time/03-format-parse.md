---
title: "Format và parse ngày giờ"
sidebar_label: Format và parse
description: DateTimeFormatter thay cho SimpleDateFormat, các formatter có sẵn theo chuẩn ISO, ký hiệu pattern và các bẫy yyyy và YYYY, MM và mm, HH và hh, parse chặt chẽ, định dạng ngày giờ trong JSON với Jackson.
tags: [date-time]
---

## Câu hỏi tự hỏi

- Format và parse ngày giờ trong Java 8+ như thế nào?
- Pattern `YYYY-MM-dd` có vấn đề gì?
- Cấu hình định dạng ngày giờ trả về trong REST API của Spring Boot thế nào?

## DateTimeFormatter

- **Format**: chuyển object ngày giờ thành chuỗi: `date.format(formatter)`.
- **Parse**: chuyển chuỗi thành object: `LocalDate.parse(text, formatter)`.

`DateTimeFormatter` **immutable và thread-safe**, nên khai báo `static final` dùng chung được, khác hẳn `SimpleDateFormat`.

### Formatter có sẵn theo chuẩn ISO-8601

| Formatter | Ví dụ |
|---|---|
| `ISO_LOCAL_DATE` | `2026-12-25` |
| `ISO_LOCAL_DATE_TIME` | `2026-12-25T09:30:00` |
| `ISO_OFFSET_DATE_TIME` | `2026-12-25T09:30:00+07:00` |
| `ISO_INSTANT` | `2026-12-25T02:30:00Z` |
| `BASIC_ISO_DATE` | `20261225` |

Gọi `toString()` hoặc `parse(text)` không truyền formatter là dùng định dạng ISO mặc định: `LocalDate.parse("2026-12-25")`.

## Ký hiệu trong pattern

| Ký hiệu | Ý nghĩa | Ví dụ |
|---|---|---|
| `yyyy` / `uuuu` | Năm | `2026` |
| `MM` / `MMM` / `MMMM` | Tháng: số / tên viết tắt / tên đầy đủ (theo locale) | `12` / `Dec` / `tháng 12` |
| `dd` | Ngày trong tháng | `25` |
| `EEE` / `EEEE` | Thứ (theo locale) | `Fri` / `Thứ Sáu` |
| `HH` | Giờ **0–23** | `21` |
| `hh` + `a` | Giờ **1–12** + SA/CH (AM/PM) | `09 PM` |
| `mm` | **Phút** | `30` |
| `ss` / `SSS` | Giây / mili giây | `05` / `123` |
| `XXX` / `VV` | Độ lệch / tên múi giờ | `+07:00` / `Asia/Ho_Chi_Minh` |
| `'...'` | Chữ giữ nguyên | `'ngày' dd` |

```java title="FormatParseDemo.java"
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.format.FormatStyle;
import java.time.format.ResolverStyle;
import java.util.Locale;

public class FormatParseDemo {
    // Thread-safe: dùng chung thoải mái
    static final DateTimeFormatter VN = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

    public static void main(String[] args) {
        LocalDateTime dt = LocalDateTime.of(2026, 12, 25, 21, 5);

        System.out.println(dt.format(VN));                                                   // 25/12/2026 21:05
        System.out.println(dt.format(DateTimeFormatter.ofPattern("EEEE, 'ngày' d MMMM yyyy", Locale.forLanguageTag("vi"))));
        System.out.println(dt.format(DateTimeFormatter.ofPattern("hh:mm a", Locale.US)));     // 09:05 PM
        System.out.println(dt.format(DateTimeFormatter.ofLocalizedDate(FormatStyle.FULL).withLocale(Locale.US)));

        ZonedDateTime zdt = dt.atZone(ZoneId.of("Asia/Ho_Chi_Minh"));
        System.out.println(zdt.format(DateTimeFormatter.ISO_OFFSET_DATE_TIME));              // 2026-12-25T21:05:00+07:00
        System.out.println(zdt.format(DateTimeFormatter.ISO_INSTANT));                       // 2026-12-25T14:05:00Z

        // Parse
        LocalDateTime parsed = LocalDateTime.parse("01/01/2027 08:00", VN);
        System.out.println("parse: " + parsed);

        // Bẫy 1: YYYY là năm theo TUẦN, không phải năm lịch
        LocalDate lastDays = LocalDate.of(2025, 12, 30);
        System.out.println("yyyy: " + lastDays.format(DateTimeFormatter.ofPattern("yyyy-MM-dd", Locale.US)));
        System.out.println("YYYY: " + lastDays.format(DateTimeFormatter.ofPattern("YYYY-MM-dd", Locale.US))); // 2026-12-30 !!

        // Bẫy 2: mm là PHÚT, MM mới là tháng
        System.out.println("dd/mm/yyyy: " + dt.format(DateTimeFormatter.ofPattern("dd/mm/yyyy")));   // 25/05/2026 !!

        // Bẫy 3: mặc định parse "khoan dung" với ngày không tồn tại
        DateTimeFormatter smart = DateTimeFormatter.ofPattern("dd/MM/uuuu");
        System.out.println("31/02 với SMART: " + LocalDate.parse("31/02/2026", smart));   // tự sửa thành 28/02
        DateTimeFormatter strict = smart.withResolverStyle(ResolverStyle.STRICT);        // STRICT cần uuuu thay cho yyyy
        try {
            LocalDate.parse("31/02/2026", strict);
        } catch (DateTimeParseException e) {
            System.out.println("31/02 với STRICT: lỗi, " + e.getMessage().replaceFirst("^.*: ", ""));
        }

        // Sai định dạng: DateTimeParseException, cần bắt khi parse dữ liệu người dùng nhập
        try {
            LocalDate.parse("2026/12/25");
        } catch (DateTimeParseException e) {
            System.out.println("sai định dạng tại vị trí " + e.getErrorIndex());
        }
    }
}
```

:::caution[Bẫy thường gặp]
- **`YYYY` là năm theo tuần** (week-based year), không phải năm lịch. Vài ngày cuối tháng 12 có thể thuộc tuần đầu tiên của năm sau, nên `YYYY` in ra năm sau. Lỗi này chỉ lộ ra vào cuối năm, và từng gây sự cố ở nhiều hệ thống lớn. Luôn dùng `yyyy` (hoặc `uuuu`).
- **`mm` là phút, `MM` là tháng.** `dd/mm/yyyy` in ra số phút ở vị trí tháng.
- **`HH` là 0–23, `hh` là 1–12** và cần đi kèm `a` (SA/CH), nếu không 9 giờ sáng và 9 giờ tối in ra giống nhau.
- **`DD` là ngày trong năm** (1–366), không phải ngày trong tháng.
- Mặc định (`ResolverStyle.SMART`), `31/02` được tự sửa thành ngày cuối tháng 2. Dùng `ResolverStyle.STRICT` (kèm `uuuu`) khi cần kiểm tra chặt dữ liệu đầu vào.
- Tên tháng, tên thứ phụ thuộc **locale**. Nên truyền locale rõ ràng thay vì dựa vào locale mặc định của máy chủ.
:::

## Định dạng ngày giờ trong REST API (Spring Boot)

Spring Boot dùng Jackson để chuyển object thành JSON. Với các kiểu `java.time`:

- Spring Boot tự đăng ký module `JavaTimeModule` và mặc định ghi theo **chuẩn ISO-8601** dạng chuỗi (`"2026-12-25T21:05:00"`), không phải dạng số timestamp.
- Đổi định dạng cho một field:

```java
public record OrderResponse(
        @JsonFormat(pattern = "dd/MM/yyyy HH:mm") LocalDateTime createdAt,
        Instant paidAt                           // giữ ISO: "2026-12-25T14:05:00Z"
) {}
```

- Nhận tham số ngày từ query string: `@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from`.

:::tip[Áp dụng thực tế]
Trong API, nên giữ **định dạng ISO-8601**, và với thời điểm thì dùng `Instant` hoặc `OffsetDateTime` để chuỗi có kèm `Z` hoặc độ lệch. Việc hiển thị "25/12/2026 21:05" theo thói quen người Việt là việc của frontend, dựa trên múi giờ và ngôn ngữ của người dùng. Backend trả về định dạng riêng (`dd/MM/yyyy`) sẽ khiến client khó xử lý và dễ nhầm múi giờ.
:::

## Tự kiểm tra

<details>
<summary>Một hệ thống in số hóa đơn theo pattern "YYYYMMdd-xxx". Ngày 29/12/2025 in ra 20261229-001. Vì sao?</summary>

`YYYY` là năm theo tuần. Ngày 29/12/2025 nằm trong tuần chứa ngày 1/1/2026, nên thuộc tuần đầu tiên của năm 2026 theo cách tính tuần. Phải dùng `yyyyMMdd`.
</details>

<details>
<summary>Có nên khai báo DateTimeFormatter là static final dùng chung không?</summary>

Nên. `DateTimeFormatter` immutable và thread-safe, nên tạo một lần và dùng chung giúp tránh tạo object lặp lại. Đây là điểm khác biệt so với `SimpleDateFormat`.
</details>

## Thực hành

### 1. Đoán kết quả



```java title="FormatPredict.java"
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.Locale;

public class FormatPredict {
    static String parse(String s) {
        try {
            return LocalDate.parse(s).toString();
        } catch (DateTimeParseException e) {
            return "lỗi";
        }
    }

    public static void main(String[] args) {
        LocalDateTime t = LocalDateTime.of(2026, 3, 5, 0, 7);
        System.out.println(t.format(DateTimeFormatter.ofPattern("d/M/yy H:m")));            // (1)
        System.out.println(t.format(DateTimeFormatter.ofPattern("dd/MM/yyyy hh:mm a", Locale.US))); // (2)
        System.out.println(t + " | " + t.plusSeconds(1));                                   // (3)
        System.out.println(LocalTime.MIDNIGHT + " " + LocalTime.of(9, 5, 0, 1_000_000));    // (4)
        System.out.println(parse("2026-3-5") + " " + parse("2026-03-05") + " " + parse("2026-03-05T10:00")); // (5)
        System.out.println(t.format(DateTimeFormatter.ofPattern("MMM|MMMM|EEE", Locale.US)));  // (6)
        System.out.println(t.format(DateTimeFormatter.ofPattern("HH'h'mm")));               // (7)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
5/3/26 0:7
05/03/2026 12:07 AM
2026-03-05T00:07 | 2026-03-05T00:07:01
00:00 09:05:00.001
lỗi 2026-03-05 lỗi
Mar|March|Thu
00h07
```

- (1) Một chữ cái thì không thêm số 0 ở đầu. Bảy phút hiện thành `0:7`, thường không phải điều bạn muốn.
- (2) 0 giờ 7 phút theo kiểu 12 giờ là `12:07 AM`.
- (3), (4) `toString()` **bỏ giây khi bằng 0**. Đừng dùng `toString()` khi cần độ dài cố định.
- (5) Định dạng ISO mặc định cần đủ hai chữ số, và `LocalDate` không nhận phần giờ.
- (7) Chữ thường trong pattern phải đặt trong dấu nháy đơn.
</details>

### 2. Sửa lỗi

Người dùng nhập ngày `05/03/2026`, chương trình cần thời điểm bắt đầu ngày đó nhưng bị lỗi.

```java title="StartOfDay.java"
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;

public class StartOfDay {
    static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    static LocalDateTime startOf(String input) {
        return LocalDateTime.parse(input, DAY);
    }

    public static void main(String[] args) {
        System.out.println(startOf("05/03/2026"));
    }
}
```

<details>
<summary>Lời giải</summary>

Chuỗi không có giờ nên không tạo được `LocalDateTime`. Java không tự đoán là 0 giờ. Đọc đúng kiểu mà dữ liệu thật sự có (`LocalDate`), rồi chuyển đổi bằng một lời gọi rõ ràng.

Chiều ngược lại cũng vậy: định dạng `LocalDate` với pattern có `HH` sẽ ném `UnsupportedTemporalTypeException`.

```java
import java.time.LocalDate;

return LocalDate.parse(input, DAY).atStartOfDay();
```
</details>

### 3. Tự viết

File Excel từ nhiều nguồn có nhiều kiểu ngày. Viết `parseDate` thử lần lượt các định dạng, **từ chối ngày không tồn tại**, và không ném exception.

```java title="FlexibleDate.java"
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.format.ResolverStyle;
import java.util.List;
import java.util.Optional;
import java.util.stream.Stream;

public class FlexibleDate {
    static final List<DateTimeFormatter> FORMATS = List.of();    // TODO: d/M/uuuu, uuuu-MM-dd, d-M-uuuu, uuuuMMdd

    static Optional<LocalDate> parseDate(String input) {
        return Optional.empty();    // TODO
    }

    public static void main(String[] args) {
        Optional<LocalDate> day = Optional.of(LocalDate.of(2026, 3, 5));
        check("05/03/2026", day, parseDate("05/03/2026"));
        check("5/3/2026", day, parseDate("5/3/2026"));
        check("có khoảng trắng", day, parseDate(" 2026-03-05 "));
        check("5-3-2026", day, parseDate("5-3-2026"));
        check("20260305", day, parseDate("20260305"));
        check("31/02 không tồn tại", Optional.empty(), parseDate("31/02/2026"));
        check("29/02 năm nhuận", Optional.of(LocalDate.of(2028, 2, 29)), parseDate("29/02/2028"));
        check("chữ", Optional.empty(), parseDate("hôm qua"));
        check("null", Optional.empty(), parseDate(null));
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- `ResolverStyle.STRICT` đi với `uuuu`, không dùng `yyyy`.
- `d` nhận cả một và hai chữ số khi đọc.
</details>

<details>
<summary>Lời giải</summary>

Không thêm `M/d/uuuu` (kiểu Mỹ) vào danh sách: `03/05/2026` sẽ hiểu được theo hai cách, và chương trình chọn sai mà không báo lỗi. Dữ liệu mơ hồ thì phải hỏi lại nguồn.

```java
static final List<DateTimeFormatter> FORMATS =
        Stream.of("d/M/uuuu", "uuuu-MM-dd", "d-M-uuuu", "uuuuMMdd")
                .map(p -> DateTimeFormatter.ofPattern(p).withResolverStyle(ResolverStyle.STRICT))
                .toList();

static Optional<LocalDate> parseDate(String input) {
    if (input == null) return Optional.empty();
    for (DateTimeFormatter f : FORMATS) {
        try {
            return Optional.of(LocalDate.parse(input.strip(), f));
        } catch (DateTimeParseException e) {
            // thử định dạng tiếp theo
        }
    }
    return Optional.empty();
}
```
</details>

## Tóm tắt 30 giây

> `DateTimeFormatter` thay cho `SimpleDateFormat`, immutable và thread-safe nên dùng chung được. Format bằng `date.format(f)`, parse bằng `LocalDate.parse(text, f)`, và bắt `DateTimeParseException` khi parse dữ liệu người dùng. Các bẫy: `YYYY` là năm theo tuần (dùng `yyyy`), `mm` là phút (tháng là `MM`), `hh` cần đi kèm `a`, chế độ mặc định tự sửa ngày không tồn tại (dùng `STRICT` với `uuuu`). API nên trao đổi theo chuẩn ISO-8601, kèm độ lệch múi giờ cho thời điểm.

## Nguồn tham khảo

- [Jenkov: Java DateTimeFormatter](https://jenkov.com/tutorials/java-date-time/datetimeformatter.html)
- [Jenkov: Parsing and Formatting Dates in Java](https://jenkov.com/tutorials/java-date-time/parsing-formatting-dates.html)
