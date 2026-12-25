---
title: Record
description: Record (Java 16+) là data class immutable, những gì trình biên dịch sinh ra, compact constructor, giới hạn và khi nào dùng.
tags: [java-core, interview]
---

## Câu hỏi phỏng vấn thường gặp

- Record là gì? Trình biên dịch tự sinh ra những gì?
- Record có immutable thật sự không?
- Record có dùng làm JPA entity được không?
- Record khác Lombok `@Data` / `@Value` thế nào?

## Bản chất: class chỉ để chứa dữ liệu

Trước Java 16, một class chỉ chứa dữ liệu cần rất nhiều code lặp: field `private final`, constructor, getter, `equals`, `hashCode`, `toString`. Record gói tất cả vào **một dòng**:

```java
public record Point(int x, int y) {}
```

Trình biên dịch tự sinh:

| Thành phần | Chi tiết |
|---|---|
| Field `private final` | `x`, `y` |
| Constructor đầy đủ (canonical) | `Point(int x, int y)` |
| Accessor | `x()` và `y()`, **không có** tiền tố `get` |
| `equals` và `hashCode` | So sánh theo **giá trị của mọi field** |
| `toString` | `Point[x=1, y=2]` |

Ngoài ra record luôn là `final` (không kế thừa được), ngầm kế thừa `java.lang.Record`, nên **không extends class khác được**, nhưng **cài đặt được interface**.

## Compact constructor, method, static factory

```java title="RecordDemo.java"
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

public class RecordDemo {
    record Money(long amount, String currency) {
        // Compact constructor: không lặp lại tham số, dùng để kiểm tra và chuẩn hóa dữ liệu
        Money {
            if (amount < 0) throw new IllegalArgumentException("Số tiền âm");
            currency = currency.toUpperCase();   // gán lại tham số trước khi field được gán
        }

        static Money vnd(long amount) { return new Money(amount, "vnd"); } // static factory

        Money plus(Money other) {                // "sửa" bằng cách trả về object mới
            if (!currency.equals(other.currency)) throw new IllegalArgumentException("Khác loại tiền");
            return new Money(amount + other.amount, currency);
        }
    }

    record Order(String id, List<String> items) {
        Order {
            items = List.copyOf(items);  // copy phòng vệ: chặn sửa list từ bên ngoài
        }
    }

    public static void main(String[] args) {
        Money a = Money.vnd(10_000);
        Money b = new Money(10_000, "VND");
        System.out.println(a);                    // Money[amount=10000, currency=VND]
        System.out.println(a.equals(b));          // true: so sánh theo giá trị
        System.out.println(a.plus(b).amount());   // 20000

        Set<Money> set = new HashSet<>(List.of(a));
        System.out.println(set.contains(b));      // true: hashCode khớp nhau

        List<String> items = new ArrayList<>(List.of("sách"));
        Order order = new Order("o1", items);
        items.add("bút");                         // sửa list gốc
        System.out.println(order.items());        // [sách]: record không bị ảnh hưởng
    }
}
```

:::caution[Bẫy: record chỉ immutable "nông"]
Field của record là `final`, nhưng nếu field là một object có thể thay đổi (như `List`, mảng, `Date`), nội dung object đó vẫn sửa được. Muốn immutable thật sự thì copy phòng vệ trong compact constructor, như `List.copyOf` ở ví dụ trên.
:::

## Khi nào dùng record?

**Nên dùng** cho các object chỉ mang dữ liệu:
- DTO: request/response của REST API. Jackson hỗ trợ record từ phiên bản 2.12.
- Value object: `Money`, `Email`, `DateRange`...
- Key ghép cho `Map`, hoặc kết quả trả về nhiều giá trị của một method.
- Projection trong Spring Data JPA.

**Không dùng** cho:
- **JPA entity**: Hibernate cần constructor không tham số, cần field thay đổi được, và cần tạo proxy bằng cách kế thừa class entity (để lazy loading). Record không đáp ứng được điều nào trong số này.
- Object có trạng thái thay đổi theo thời gian.

| | Record | Lombok `@Value` | Lombok `@Data` |
|---|---|---|---|
| Có sẵn trong ngôn ngữ | ✅ | ❌ (thư viện) | ❌ (thư viện) |
| Immutable | ✅ | ✅ | ❌ (có setter) |
| Tên accessor | `x()` | `getX()` | `getX()` |
| Kế thừa class khác | ❌ | ❌ (class `final`) | ✅ |

## Tự kiểm tra

<details>
<summary>Có thể khai báo thêm field instance trong thân record không?</summary>

Không. Record chỉ có các field được khai báo trong phần header (các component). Bạn được thêm field `static`, method, constructor phụ (constructor phụ phải gọi tới constructor canonical bằng `this(...)`).
</details>

<details>
<summary>Hai record khác kiểu nhưng có cùng các field và giá trị thì equals có trả về true không?</summary>

Không. `equals` do trình biên dịch sinh ra kiểm tra cùng kiểu trước, rồi mới so sánh giá trị từng field.
</details>

## Tóm tắt 30 giây

> Record là class `final` chỉ để chứa dữ liệu. Trình biên dịch tự sinh field `private final`, constructor, accessor, và `equals`/`hashCode`/`toString` theo giá trị. Dùng compact constructor để kiểm tra dữ liệu và copy phòng vệ, vì record chỉ immutable nông. Record rất hợp cho DTO và value object, nhưng không dùng làm JPA entity.

## Nguồn tham khảo

- [Jenkov: Java Record](https://jenkov.com/tutorials/java/record.html)
