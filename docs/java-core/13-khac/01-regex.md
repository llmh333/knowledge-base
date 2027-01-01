---
title: "Regular expression"
sidebar_label: Regex
description: Pattern và Matcher, matches, find, lookingAt, nhóm và nhóm có tên, replaceAll, split, cú pháp thường dùng, greedy và lazy, biên dịch Pattern một lần, ReDoS do backtracking.
tags: [tools, regex]
---

## Câu hỏi tự hỏi

- `matches()` và `find()` khác nhau thế nào?
- Tại sao không nên gọi `String.matches()` trong vòng lặp?
- `Pattern` và `Matcher` có thread-safe không?
- Greedy và lazy quantifier khác nhau thế nào?

## Bản chất: Pattern là bản thiết kế, Matcher là người đi tìm

Regex (regular expression) là một chuỗi mô tả **mẫu** của văn bản: "một chữ cái, tiếp theo là 9 chữ số", "một chuỗi có dạng email". Trong Java có hai class chính, thuộc package `java.util.regex`:

| Class | Vai trò | Thread-safe? |
|---|---|---|
| `Pattern` | Regex **đã được biên dịch**. Biên dịch tốn chi phí, nên làm một lần và dùng lại | **Có**: nên khai báo `static final` |
| `Matcher` | Áp một `Pattern` lên một chuỗi cụ thể, có trạng thái (vị trí đang tìm, nhóm vừa khớp) | **Không**: mỗi lần dùng tạo mới bằng `pattern.matcher(text)` |

`String.matches(regex)`, `String.replaceAll(regex, ...)` và `String.split(regex)` tiện, nhưng **biên dịch lại regex mỗi lần gọi** (riêng `split` có tối ưu cho trường hợp một ký tự đơn giản). Gọi trong vòng lặp lớn hoặc trên đường xử lý request thì nên dùng `Pattern` đã biên dịch sẵn.

## Cú pháp hay dùng

| Cú pháp | Ý nghĩa | Ví dụ |
|---|---|---|
| `.` | Một ký tự bất kỳ (trừ xuống dòng) | `a.c` khớp `abc`, `a-c` |
| `[abc]`, `[a-z]`, `[^0-9]` | Một ký tự trong tập, trong khoảng, **không** thuộc tập | `[0-9a-f]` một chữ số hexa |
| `\d`, `\w`, `\s` | Chữ số, ký tự từ (`[a-zA-Z0-9_]`), khoảng trắng. Viết hoa là phủ định | `\d{3}` |
| `^`, `$`, `\b` | Đầu chuỗi, cuối chuỗi, ranh giới từ | `^\d+$` cả chuỗi chỉ gồm số |
| `*`, `+`, `?` | 0 lần trở lên, 1 lần trở lên, 0 hoặc 1 lần | `colou?r` |
| `{n}`, `{n,m}` | Đúng n lần, từ n tới m lần | `\d{9,10}` |
| `(...)`, `(?<name>...)`, `(?:...)` | Nhóm bắt giữ, nhóm có tên, nhóm không bắt giữ | `(?<year>\d{4})` |
| `a\|b` | Hoặc | `(jpg\|png)` |

Trong chuỗi Java, dấu `\` phải viết thành `\\`: regex `\d+` được viết là `"\\d+"`.

## Ví dụ

```java title="RegexDemo.java"
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class RegexDemo {
    // Biên dịch MỘT lần, dùng chung cho mọi thread
    static final Pattern VN_PHONE = Pattern.compile("(?:\\+84|0)(3|5|7|8|9)\\d{8}");
    static final Pattern ORDER_CODE = Pattern.compile("ORD-(?<year>\\d{4})-(?<seq>\\d+)");

    public static void main(String[] args) {
        // matches: CẢ chuỗi phải khớp. find: tìm một ĐOẠN khớp. lookingAt: khớp từ ĐẦU chuỗi
        String text = "Gọi 0912345678 hoặc +84387654321";
        Matcher m = VN_PHONE.matcher(text);
        System.out.println("matches(): " + m.matches());
        System.out.println("lookingAt(): " + VN_PHONE.matcher("0912345678 là số của An").lookingAt());
        m.reset();
        while (m.find()) {                                       // find lặp qua từng đoạn khớp
            System.out.println("find(): " + m.group() + " tại [" + m.start() + ", " + m.end() + "), đầu số " + m.group(1));
        }

        // Nhóm có tên
        Matcher om = ORDER_CODE.matcher("Đơn ORD-2026-0042 đã giao");
        if (om.find()) {
            System.out.println("năm " + om.group("year") + ", số thứ tự " + Integer.parseInt(om.group("seq")));
        }

        // replaceAll với tham chiếu nhóm $1, $2: đổi định dạng ngày
        System.out.println("25/12/2026".replaceAll("(\\d{2})/(\\d{2})/(\\d{4})", "$3-$2-$1"));

        // Che bớt số điện thoại trong log
        System.out.println(VN_PHONE.matcher(text).replaceAll(r -> r.group().substring(0, 4) + "******"));

        // split theo nhiều dấu phân cách, bỏ khoảng trắng thừa
        System.out.println(List.of("java, spring;  docker ,sql".split("\\s*[,;]\\s*")));

        // Greedy và lazy
        String html = "<b>đậm</b> và <i>nghiêng</i>";
        System.out.println("greedy: " + Pattern.compile("<.+>").matcher(html).results().map(r -> r.group()).toList());
        System.out.println("lazy:   " + Pattern.compile("<.+?>").matcher(html).results().map(r -> r.group()).toList());

        // Ký tự đặc biệt trong dữ liệu người dùng: dùng Pattern.quote
        String keyword = "1+1";
        System.out.println("không quote: " + "tính 1+1=2".matches(".*" + keyword + ".*"));      // + là lượng từ!
        System.out.println("có quote:    " + "tính 1+1=2".matches(".*" + Pattern.quote(keyword) + ".*"));

        // Cờ: không phân biệt hoa thường
        System.out.println(Pattern.compile("spring", Pattern.CASE_INSENSITIVE).matcher("Học Spring Boot").find());
    }
}
```

## Greedy và lazy

Mặc định các lượng từ `*`, `+`, `{n,m}` là **greedy** (tham lam): khớp **dài nhất có thể**. `<.+>` trên `<b>đậm</b>` khớp cả chuỗi, từ `<` đầu tới `>` cuối. Thêm `?` phía sau (`*?`, `+?`) để thành **lazy**: khớp **ngắn nhất có thể**, nên `<.+?>` chỉ khớp `<b>`.

:::caution[Bẫy thường gặp]
- **`matches()` yêu cầu khớp toàn bộ chuỗi**, như thể có sẵn `^...$`. `find()` chỉ cần một đoạn bên trong. Dùng nhầm `matches()` để "tìm xem có số điện thoại trong chuỗi không" sẽ luôn ra `false`.
- **Gọi `group()` trước khi `find()` hoặc `matches()` thành công** ném `IllegalStateException`.
- **Ghép dữ liệu người dùng vào regex** mà không `Pattern.quote` thì các ký tự `.`, `+`, `(`, `[` bị hiểu là cú pháp. Tương tự, trong chuỗi thay thế của `replaceAll`, `$` và `\` có nghĩa đặc biệt: dùng `Matcher.quoteReplacement`.
- **ReDoS** (Regular expression Denial of Service): regex có lượng từ lồng nhau như `(a+)+$` gặp chuỗi `aaaaaaaaaaaaaaaaaaaaaaaaaaaa!` sẽ thử số cách tách tăng theo cấp số mũ (backtracking), làm một request treo CPU hàng phút. Tránh lượng từ lồng nhau và giới hạn độ dài đầu vào trước khi áp regex.
:::

:::tip[Góc senior]
- Đừng tự viết regex cho email "chuẩn RFC": rất dài và vẫn sai. Trong Spring, dùng `@Email` của Bean Validation cho kiểm tra cơ bản, và xác nhận thật bằng cách gửi mail.
- Regex không phù hợp để phân tích HTML, JSON hay XML lồng nhau. Dùng parser chuyên dụng (Jsoup, Jackson).
- Regex khó đọc sau vài tháng: đặt tên hằng số rõ ràng, dùng nhóm có tên, và viết unit test với cả trường hợp khớp lẫn không khớp.
:::

## Tự kiểm tra

<details>
<summary>"abc123".matches("\\d+") trả về gì? Còn Pattern.compile("\\d+").matcher("abc123").find()?</summary>

`matches` trả về `false` vì cả chuỗi phải toàn chữ số. `find` trả về `true` vì tìm thấy đoạn `123`.
</details>

<details>
<summary>Có nên khai báo một Matcher static final để dùng chung cho mọi request?</summary>

Không. `Matcher` giữ trạng thái (vị trí tìm, kết quả nhóm) nên không thread-safe. Khai báo `Pattern` là `static final`, và mỗi lần cần thì tạo `Matcher` mới bằng `pattern.matcher(text)`, việc này rất rẻ.
</details>

## Thực hành

### 1. Đoán kết quả



```java title="RegexPredict.java"
import java.util.Arrays;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class RegexPredict {
    public static void main(String[] args) {
        System.out.println(Arrays.toString("a,b,,c,,".split(",")));          // (1)
        System.out.println(Arrays.toString("a,b,,c,,".split(",", -1)));      // (2)
        System.out.println("192.168.1.1".split(".").length);                 // (3)
        System.out.println("aaa".replaceAll("a*", "x"));                     // (4)
        System.out.println("abc".matches("b") + " " + "abc".matches(".*b.*")); // (5)
        System.out.println("giá 15k, 200k".replaceAll("(\\d+)k", "$1.000"));  // (6)
        Matcher m = Pattern.compile("(a)|(b)").matcher("b");
        m.find();
        System.out.println(m.group(0) + " " + m.group(1) + " " + m.group(2)); // (7)
        System.out.println("Mật khẩu1".matches("(?=.*\\d)(?=.*[A-Z]).{8,}")); // (8)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
[a, b, , c]
[a, b, , c, , ]
0
xx
false true
giá 15.000, 200.000
b null b
true
```

- (1) `split` bỏ các phần rỗng ở **cuối**, nhưng giữ ở giữa. (2) Thêm `-1` thì giữ tất cả. Đọc CSV mà quên `-1` sẽ thiếu cột.
- (3) `.` khớp mọi ký tự nên mọi phần đều rỗng, và bị bỏ hết. Viết `split("\\.")`.
- (4) `a*` khớp `aaa`, rồi khớp thêm một chuỗi rỗng ở cuối.
- (7) Nhóm không tham gia vào kết quả thì là `null`.
- (8) `(?=...)` kiểm tra mà không tiêu thụ ký tự, nên ghép được nhiều điều kiện.
</details>

### 2. Sửa lỗi

Đổi chuỗi tiền `"1.250.000"` thành số nhưng báo lỗi.

```java title="ParseMoney.java"
public class ParseMoney {
    static long parse(String s) {
        return Long.parseLong(s.replaceAll(".", ""));
    }

    public static void main(String[] args) {
        System.out.println(parse("1.250.000"));
    }
}
```

<details>
<summary>Lời giải</summary>

Tham số đầu của `replaceAll` là **regex**, nên `.` khớp mọi ký tự và xóa sạch chuỗi. `replace` thì thay chuỗi thường, và dù không có chữ "All" trong tên, nó vẫn thay **mọi** chỗ. Không cần regex thì dùng `replace`.

```java
return Long.parseLong(s.replace(".", ""));
```
</details>

### 3. Tự viết

Viết `render`: thay `{ten}` trong mẫu bằng giá trị trong map. Key không có thì giữ nguyên. Giá trị chứa `$` hoặc `\` vẫn phải đúng.

```java title="TemplateRender.java"
import java.util.Map;

public class TemplateRender {
    static String render(String template, Map<String, String> values) {
        return template;    // TODO
    }

    public static void main(String[] args) {
        Map<String, String> v = Map.of("ten", "An", "gia", "$5", "duong_dan", "C:\\tmp", "a", "{ten}");
        check("một chỗ", "Chào An!", render("Chào {ten}!", v));
        check("nhiều chỗ", "An và An", render("{ten} và {ten}", v));
        check("giá trị có dấu $", "Giá $5", render("Giá {gia}", v));
        check("giá trị có dấu \\", "Mở C:\\tmp", render("Mở {duong_dan}", v));
        check("không có key thì giữ nguyên", "Gửi {khac}", render("Gửi {khac}", v));
        check("không thay lồng nhau", "{ten}", render("{a}", v));
        check("không có gì để thay", "a { b } {}", render("a { b } {}", v));
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- `Matcher.replaceAll` có bản nhận một hàm: từ kết quả khớp trả về chuỗi thay thế.
- `Matcher.quoteReplacement` vô hiệu hóa `$` và `\` trong chuỗi thay thế.
</details>

<details>
<summary>Lời giải</summary>

Duyệt mẫu **một lần** nên giá trị chứa `{ten}` không bị thay tiếp. Cách viết vòng lặp `template.replace("{" + key + "}", value)` cho từng key thì bị, và kết quả còn phụ thuộc thứ tự của map.

```java
import java.util.regex.Matcher;
import java.util.regex.Pattern;

private static final Pattern PLACEHOLDER = Pattern.compile("\\{(\\w+)}");

static String render(String template, Map<String, String> values) {
    return PLACEHOLDER.matcher(template).replaceAll(r ->
            Matcher.quoteReplacement(values.getOrDefault(r.group(1), r.group())));
}
```
</details>

## Tóm tắt 30 giây

> `Pattern` là regex đã biên dịch, thread-safe, nên khai báo `static final` và dùng lại. `Matcher` có trạng thái, không thread-safe, tạo mới mỗi lần dùng. `matches()` khớp cả chuỗi, `find()` tìm từng đoạn, `lookingAt()` khớp từ đầu chuỗi. Dùng nhóm `(...)` và nhóm có tên `(?<name>...)` để lấy từng phần, `$1` trong chuỗi thay thế. Lượng từ mặc định là greedy, thêm `?` để thành lazy. `String.matches` biên dịch lại regex mỗi lần gọi. Dùng `Pattern.quote` cho dữ liệu người dùng, và tránh lượng từ lồng nhau để không bị ReDoS.

## Nguồn tham khảo

- [Jenkov: Java Regex - Pattern](https://jenkov.com/tutorials/java-regex/pattern.html)
- [Jenkov: Java Regex - Matcher](https://jenkov.com/tutorials/java-regex/matcher.html)
- [Jenkov: Java Regex - Regular Expression Syntax](https://jenkov.com/tutorials/java-regex/syntax.html)
