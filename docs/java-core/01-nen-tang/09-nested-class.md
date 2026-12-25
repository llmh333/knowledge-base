---
title: Nested class
description: Static nested class, inner class, local class, anonymous class, effectively final và nguy cơ rò rỉ bộ nhớ.
tags: [java-core, oop, interview]
---

## Câu hỏi phỏng vấn thường gặp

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

## Tóm tắt 30 giây

> Static nested class không gắn với object bên ngoài, dùng như class bình thường được gom nhóm. Inner class giữ một tham chiếu ẩn tới object bên ngoài, nên truy cập được field của outer nhưng có thể gây rò rỉ bộ nhớ nếu sống lâu hơn outer. Biến cục bộ dùng trong anonymous class hoặc lambda phải effectively final, vì giá trị của nó được copy vào object. Không cần truy cập outer thì luôn dùng `static`.

## Nguồn tham khảo

- [Jenkov: Java Nested Classes](https://jenkov.com/tutorials/java/nested-classes.html)
