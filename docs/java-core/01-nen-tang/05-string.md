---
title: String
description: String immutable, String pool, == và equals, intern, StringBuilder vs StringBuffer, compact strings, text block.
tags: [java-core, string, interview]
---

## Câu hỏi phỏng vấn thường gặp

- Tại sao `String` là immutable? Lợi ích là gì?
- String pool là gì? `new String("a")` tạo ra bao nhiêu object?
- `==` và `equals()` khác nhau thế nào khi so sánh String?
- `String`, `StringBuilder`, `StringBuffer` khác nhau thế nào?

## Bản chất: String là immutable

Một object `String` sau khi tạo thì **không bao giờ thay đổi**. Mọi method trông như "sửa" chuỗi (`concat`, `replace`, `toUpperCase`, `substring`...) đều **trả về object mới**, còn object cũ giữ nguyên.

```java
String s = "hello";
s.toUpperCase();        // tạo "HELLO" rồi bỏ đi, s vẫn là "hello"
s = s.toUpperCase();    // gán biến s trỏ sang object mới "HELLO"
```

Tại sao Java thiết kế String immutable?

1. **String pool**: nhiều biến có thể dùng chung một object mà không sợ biến này sửa làm hỏng biến kia.
2. **Thread-safe** sẵn: không ai sửa được thì không có race condition.
3. **Bảo mật**: tên file, URL, tên class, câu SQL đã được kiểm tra thì không thể bị đổi sau đó.
4. **Cache được hashCode**: `String` tính `hashCode` một lần rồi lưu lại, nên làm key cho `HashMap` rất nhanh.

### Bên trong một String

Trước Java 9, String lưu ký tự trong mảng `char[]` theo UTF-16, mỗi ký tự 2 byte. Từ Java 9 có **compact strings**: String được lưu trong mảng `byte[]`. Nếu toàn bộ ký tự thuộc bảng Latin-1, mỗi ký tự chỉ tốn 1 byte. Chuỗi tiếng Việt có dấu thì vẫn dùng 2 byte cho mỗi ký tự.

## String pool, `==` và `equals`

**String pool** là vùng nhớ đặc biệt trên heap, nơi JVM lưu các **string literal**. Khi bạn viết `"hello"` trong code, JVM tìm trong pool. Có rồi thì dùng lại, chưa có thì tạo mới và đưa vào pool.

```java title="StringPoolDemo.java"
public class StringPoolDemo {
    public static void main(String[] args) {
        String a = "java";              // lấy từ pool
        String b = "java";              // dùng lại đúng object đó
        String c = new String("java");  // luôn tạo object MỚI ngoài pool
        String d = c.intern();          // trả về object tương ứng trong pool

        System.out.println(a == b);       // true: cùng một object
        System.out.println(a == c);       // false: khác object
        System.out.println(a.equals(c));  // true: cùng nội dung
        System.out.println(a == d);       // true

        // Hằng số được tính lúc biên dịch nên vẫn vào pool
        String e = "ja" + "va";
        System.out.println(a == e);       // true

        // Nối chuỗi lúc chạy tạo object mới
        String part = "ja";
        String f = part + "va";
        System.out.println(a == f);       // false
    }
}
```

```mermaid
flowchart LR
  a[a] --> P
  b[b] --> P
  d[d] --> P
  subgraph Heap
    subgraph Pool["String pool"]
      P["'java'"]
    end
    C["'java'<br/>(tạo bởi new)"]
  end
  c[c] --> C
```

:::caution[Bẫy phỏng vấn]
- **Luôn so sánh nội dung String bằng `equals()`.** `==` chỉ "tình cờ" đúng khi hai biến cùng trỏ vào pool.
- **`new String("java")` tạo bao nhiêu object?** Tối đa 2: literal `"java"` trong pool (nếu chưa có) và một object mới trên heap. Trong code thực tế không có lý do gì để viết `new String("...")`.
- **Tránh `NullPointerException`**: viết `"admin".equals(role)` thay vì `role.equals("admin")`, hoặc dùng `Objects.equals(a, b)`.
:::

## `String`, `StringBuilder`, `StringBuffer`

| | `String` | `StringBuilder` | `StringBuffer` |
|---|---|---|---|
| Thay đổi được | Không | Có | Có |
| Thread-safe | Có (vì immutable) | **Không** | Có (các method `synchronized`) |
| Hiệu năng khi nối nhiều lần | Chậm | **Nhanh nhất** | Chậm hơn `StringBuilder` một chút |
| Khi nào dùng | Mặc định | Nối chuỗi trong vòng lặp | Gần như không dùng nữa |

```java title="ConcatDemo.java"
public class ConcatDemo {
    public static void main(String[] args) {
        int n = 20_000;

        long start = System.nanoTime();
        String s = "";
        for (int i = 0; i < n; i++) {
            s += i;            // mỗi vòng tạo một String mới và copy toàn bộ chuỗi cũ: O(n^2)
        }
        long t1 = System.nanoTime() - start;

        start = System.nanoTime();
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < n; i++) {
            sb.append(i);      // ghi tiếp vào cùng một buffer: O(n)
        }
        String result = sb.toString();
        long t2 = System.nanoTime() - start;

        System.out.println(s.equals(result));  // true
        System.out.printf("String +=: %d ms, StringBuilder: %d ms%n", t1 / 1_000_000, t2 / 1_000_000);
    }
}
```

:::note[Góc senior: trình biên dịch làm gì với dấu +]
Tài liệu cũ (kể cả Jenkov) giải thích rằng `a + b` được biên dịch thành `new StringBuilder(a).append(b).toString()`. Điều này đúng tới Java 8. Từ **Java 9**, trình biên dịch dùng `invokedynamic` gọi tới `StringConcatFactory`, để JVM tự chọn cách nối tối ưu lúc chạy. Một câu lệnh nối chuỗi đơn lẻ vì thế rất hiệu quả. Nhưng **nối trong vòng lặp thì vẫn chậm**, vì mỗi vòng vẫn tạo ra một String mới. Kết luận không đổi: trong vòng lặp hãy dùng `StringBuilder`.
:::

## Các method hay dùng

```java
String s = "  Hello, Java  ";
s.trim();                 // "Hello, Java": bỏ khoảng trắng ASCII hai đầu
s.strip();                // giống trim nhưng hiểu cả khoảng trắng Unicode (Java 11+)
s.isBlank();              // true nếu rỗng hoặc chỉ toàn khoảng trắng (Java 11+)
"a,b,,c".split(",");      // ["a", "b", "", "c"]: tham số là REGEX
"a.b.c".split("\\.");     // phải escape dấu chấm vì "." trong regex nghĩa là "mọi ký tự"
String.join("-", "a", "b"); // "a-b"
"abc".repeat(2);          // "abcabc" (Java 11+)
"Java".substring(1, 3);   // "av": từ chỉ số 1 đến trước chỉ số 3
"Java".chars().count();   // 4
String.valueOf(42);       // "42": đổi giá trị bất kỳ sang String
```

### Text block (Java 15+)

```java
String json = """
        {
          "name": "An",
          "age": 25
        }
        """;
```

Text block giữ nguyên xuống dòng, và tự bỏ phần thụt lề chung dựa theo vị trí của dấu `"""` đóng. Rất tiện để viết JSON, SQL, HTML trong code hoặc trong test.

## Tự kiểm tra

<details>
<summary>String s = "a"; s = s + "b"; Có bao nhiêu object String được tạo ra?</summary>

Literal `"a"` và `"b"` nằm trong pool. Phép nối lúc chạy tạo thêm object mới `"ab"`. Biến `s` được gán sang object mới, còn `"a"` không hề bị thay đổi.
</details>

<details>
<summary>Tại sao String thường được chọn làm key của HashMap?</summary>

Vì String immutable: `hashCode` không bao giờ đổi nên phần tử không bị "lạc" bucket, và `hashCode` được cache sau lần tính đầu tiên nên tra cứu nhanh. String cũng override `equals`/`hashCode` theo nội dung.
</details>

<details>
<summary>Khi nào StringBuilder không an toàn?</summary>

Khi nhiều thread cùng ghi vào **một** object `StringBuilder`. Các method của nó không đồng bộ, nên dữ liệu có thể bị xen lẫn hoặc hỏng. Trường hợp thường gặp, mỗi method tạo `StringBuilder` cục bộ của riêng nó, thì hoàn toàn an toàn.
</details>

## Tóm tắt 30 giây

> String là immutable: mọi thao tác "sửa" đều tạo object mới. Nhờ vậy String an toàn đa luồng, cache được hashCode và dùng chung được trong String pool. Literal được đưa vào pool, còn `new String` luôn tạo object mới, nên phải so sánh nội dung bằng `equals`. Nối chuỗi trong vòng lặp thì dùng `StringBuilder`. `StringBuffer` là bản đồng bộ, gần như không còn dùng.

## Nguồn tham khảo

- [Jenkov: Java String](https://jenkov.com/tutorials/java/strings.html)
