---
title: Nested class
description: Static nested class, inner class, local class, anonymous class, effectively final và nguy cơ rò rỉ bộ nhớ.
tags: [java-core, oop]
---

## Câu hỏi tự hỏi

- Static nested class khác inner class thế nào?
- Tại sao biến cục bộ dùng trong anonymous class hoặc lambda phải là "effectively final"?
- Inner class có thể gây memory leak như thế nào?

## 4 loại nested class

| Loại | Khai báo ở đâu | Giữ tham chiếu tới object bên ngoài | Ví dụ dùng |
|---|---|---|---|
| **Static nested class** | Trong class, có `static` | **Không** | Builder, `Map.Entry`, class hỗ trợ |
| **Inner class** (non-static) | Trong class, không có `static` | **Có** | Iterator của một collection |
| **Local class** | Trong một method | Có (nếu method không static) | Ít dùng |
| **Anonymous class** | Ngay tại biểu thức `new` | Có (nếu ở ngữ cảnh không static) | Cài đặt nhanh một interface (trước khi có lambda) |

## Static nested class và inner class

```java title="NestedClassDemo.java"
public class NestedClassDemo {
    private String name = "outer";

    // Static nested: như một class bình thường, chỉ được đặt bên trong để gom nhóm
    static class StaticNested {
        String hello() { return "static nested, không truy cập được field name"; }
    }

    // Inner: mỗi object Inner gắn với một object NestedClassDemo cụ thể
    class Inner {
        private String name = "inner";
        String hello() {
            return name + " / " + NestedClassDemo.this.name; // truy cập field bị che của outer
        }
    }

    public static void main(String[] args) {
        StaticNested s = new StaticNested();               // không cần object outer
        System.out.println(s.hello());

        NestedClassDemo outer = new NestedClassDemo();
        NestedClassDemo.Inner inner = outer.new Inner();   // BẮT BUỘC có object outer
        System.out.println(inner.hello());                 // inner / outer
    }
}
```

Bên dưới, trình biên dịch thêm vào mỗi inner class một field ẩn trỏ tới object bên ngoài (`this$0`). Nhờ field này, inner class đọc được field của outer. Nhưng chính field này cũng là nguồn gốc của rò rỉ bộ nhớ.

:::caution[Bẫy: rò rỉ bộ nhớ với inner class]
Nếu object inner (hoặc anonymous class) sống lâu hơn object outer (ví dụ được đăng ký làm listener, đưa vào cache, hay gửi sang thread khác), nó giữ object outer không cho GC thu hồi, kèm theo mọi thứ outer đang tham chiếu tới.

**Quy tắc:** nếu nested class không cần truy cập object bên ngoài, **luôn khai báo `static`**.
:::

## Local class, anonymous class và "effectively final"

```java title="AnonymousClassDemo.java"
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

public class AnonymousClassDemo {
    public static void main(String[] args) {
        List<String> names = new ArrayList<>(List.of("Bình", "An", "Châu"));
        String suffix = "!";              // effectively final: không bị gán lại sau đó

        // Anonymous class: vừa khai báo vừa tạo object cài đặt Comparator
        names.sort(new Comparator<String>() {
            @Override
            public int compare(String a, String b) {
                return a.length() - b.length();
            }
        });

        // Lambda: cách viết gọn hơn cho interface chỉ có một method trừu tượng
        names.forEach(n -> System.out.println(n + suffix));
        // suffix = "?";                  // nếu bỏ comment dòng này, dòng lambda bên trên báo lỗi biên dịch
    }
}
```

**Tại sao phải effectively final?** Biến cục bộ nằm trên stack và biến mất khi method kết thúc, nhưng object anonymous class hoặc lambda có thể sống lâu hơn. Vì vậy Java **copy giá trị** của biến vào object đó. Nếu biến được phép thay đổi sau khi copy, bản gốc và bản sao sẽ lệch nhau và gây khó hiểu. Java chặn luôn điều này bằng cách bắt biến không được gán lại.

| | Anonymous class | Lambda |
|---|---|---|
| `this` trỏ tới | Chính object anonymous class | Object của class **bao ngoài** |
| Cài đặt được | Interface có nhiều method, abstract class | Chỉ functional interface (một method trừu tượng) |
| Có state riêng (field) | Có | Không |

## Khi nào dùng nested class?

- **Gom nhóm logic**: class chỉ phục vụ một class khác, như `Node` trong `LinkedList` hay `Builder` của một object.
- **Đóng gói**: để nested class là `private` thì bên ngoài không thấy được nó.
- **Builder pattern** là ứng dụng phổ biến nhất của static nested class:

```java
User user = new User.Builder("an@example.com")
        .name("An")
        .age(25)
        .build();
```

## Tự kiểm tra

<details>
<summary>Tạo object inner class từ một method static của chính class outer có được không?</summary>

Không trực tiếp được, vì method static không có `this` để làm object outer. Phải tạo object outer trước rồi viết `outer.new Inner()`, hoặc đổi nested class thành `static`.
</details>

<details>
<summary>Tại sao Builder thường là static nested class mà không phải inner class?</summary>

Builder được tạo **trước** khi có object chính (nó dùng để tạo object chính), nên không có object outer nào để gắn vào. Nó chỉ cần nằm bên trong để truy cập được constructor `private` của class chính.
</details>

## Thực hành

### 1. Đoán kết quả



```java title="ScopePredict.java"
public class ScopePredict {
    private int x = 1;
    private static int created = 0;

    class Inner {
        int x = 2;
        Inner() { created++; }
        void print(int x) {
            System.out.println(x + " " + this.x + " " + ScopePredict.this.x);
        }
        void bump() { ScopePredict.this.x += 10; }
    }

    public static void main(String[] args) {
        ScopePredict p = new ScopePredict();
        ScopePredict q = new ScopePredict();
        Inner a = p.new Inner();
        Inner b = p.new Inner();
        Inner c = q.new Inner();
        a.print(3);                          // (1)
        a.bump();
        b.print(3);                          // (2)
        c.print(3);                          // (3)
        System.out.println(created);         // (4)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
3 2 1
3 2 11
3 2 1
3
```

- (1) `x` là tham số gần nhất, `this.x` là field của `Inner`, `ScopePredict.this.x` là field của object bên ngoài.
- (2) `a` và `b` cùng gắn với `p`, nên `b` thấy thay đổi do `a.bump()` tạo ra.
- (3) `c` gắn với `q`, là một object khác, không bị ảnh hưởng.
- (4) `created` là `static`, đếm chung cho tất cả.
</details>

### 2. Sửa lỗi

Mỗi `Report` chỉ cần giữ tiêu đề và kích thước dữ liệu gốc, nhưng chương trình hết bộ nhớ khi giữ 20 báo cáo. Chạy bằng `java -Xmx64m ReportLeak.java`.

```java title="ReportLeak.java"
import java.util.ArrayList;
import java.util.List;

public class ReportLeak {
    private final byte[] rawData = new byte[10 * 1024 * 1024];    // 10 MB dữ liệu thô

    class Report {
        final String title;
        Report(String title) { this.title = title; }
        int rawSize() { return rawData.length; }
    }

    Report build(int i) { return new Report("Báo cáo " + i); }

    public static void main(String[] args) {
        List<Report> reports = new ArrayList<>();
        for (int i = 1; i <= 20; i++) {
            reports.add(new ReportLeak().build(i));
        }
        System.out.println("Đã giữ " + reports.size() + " báo cáo");
    }
}
```

<details>
<summary>Lời giải</summary>

`Report` là inner class và có dùng `rawData`, nên mỗi object giữ một tham chiếu ẩn tới `ReportLeak`, kèm theo 10 MB dữ liệu thô. Đổi sang `static` thì tham chiếu đó mất đi, và phần dữ liệu cần dùng được truyền vào qua constructor.

Từ JDK 18, `javac` tự bỏ tham chiếu ẩn nếu inner class không hề dùng tới object bên ngoài. Đừng dựa vào điều này: chỉ cần ai đó đọc một field của class ngoài là rò rỉ quay lại.

```java
static class Report {

final int rawSize;
Report(String title, int rawSize) {
    this.title = title;
    this.rawSize = rawSize;    // chỉ giữ con số cần dùng, không giữ cả mảng
}
int rawSize() { return rawSize; }

Report build(int i) { return new Report("Báo cáo " + i, rawData.length); }
```
</details>

### 3. Tự viết

Viết `Builder` là static nested class cho `HttpRequest`. Mặc định method là `GET`, timeout 30 giây. Thiếu `url` thì `build()` ném `IllegalStateException`.

```java title="BuilderDemo.java"
public class BuilderDemo {
    static class HttpRequest {
        final String url;
        final String method;
        final int timeoutSeconds;

        private HttpRequest(Builder b) {
            this.url = b.url;
            this.method = b.method;
            this.timeoutSeconds = b.timeoutSeconds;
        }

        static class Builder {
            private String url;
            private String method = "GET";
            private int timeoutSeconds = 30;

            // TODO: gán giá trị vào field và kiểm tra url trong build()
            Builder url(String url) { return this; }
            Builder method(String method) { return this; }
            Builder timeoutSeconds(int seconds) { return this; }
            HttpRequest build() { return new HttpRequest(this); }
        }
    }

    static boolean failsWithoutUrl() {
        try {
            new HttpRequest.Builder().method("POST").build();
            return false;
        } catch (IllegalStateException e) {
            return true;
        }
    }

    public static void main(String[] args) {
        HttpRequest r = new HttpRequest.Builder().url("/orders").build();
        check("url", "/orders", r.url);
        check("method mặc định", "GET", r.method);
        check("timeout mặc định", 30, r.timeoutSeconds);
        HttpRequest p = new HttpRequest.Builder().url("/orders").method("POST").timeoutSeconds(5).build();
        check("đổi method", "POST", p.method);
        check("đổi timeout", 5, p.timeoutSeconds);
        check("thiếu url thì báo lỗi", true, failsWithoutUrl());
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- Mỗi method gán field rồi `return this` để nối được nhiều lời gọi.
- Constructor của `HttpRequest` là `private`, nhưng class lồng bên trong vẫn gọi được.
</details>

<details>
<summary>Lời giải</summary>

Kiểm tra điều kiện trong `build()` đảm bảo không bao giờ có một `HttpRequest` thiếu dữ liệu.

```java
Builder url(String url) { this.url = url; return this; }
Builder method(String method) { this.method = method; return this; }
Builder timeoutSeconds(int seconds) { this.timeoutSeconds = seconds; return this; }
HttpRequest build() {
    if (url == null) throw new IllegalStateException("Thiếu url");
    return new HttpRequest(this);
}
```
</details>

## Tóm tắt 30 giây

> Static nested class không gắn với object bên ngoài, dùng như class bình thường được gom nhóm. Inner class giữ một tham chiếu ẩn tới object bên ngoài, nên truy cập được field của outer nhưng có thể gây rò rỉ bộ nhớ nếu sống lâu hơn outer. Biến cục bộ dùng trong anonymous class hoặc lambda phải effectively final, vì giá trị của nó được copy vào object. Không cần truy cập outer thì luôn dùng `static`.

## Nguồn tham khảo

- [Jenkov: Java Nested Classes](https://jenkov.com/tutorials/java/nested-classes.html)
