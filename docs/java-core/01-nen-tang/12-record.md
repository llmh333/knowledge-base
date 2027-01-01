---
title: Record
description: Record (Java 16+) là data class immutable, những gì trình biên dịch sinh ra, compact constructor, giới hạn và khi nào dùng.
tags: [java-core]
---

## Câu hỏi tự hỏi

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

## Thực hành

### 1. Đoán kết quả



```java title="RecordPredict.java"
import java.util.Arrays;

public class RecordPredict {
    record Point(int x, int y) {
        Point(int both) { this(both, both); }
        double length() { return Math.sqrt(x * x + y * y); }
    }
    record Tags(String[] values) { }

    public static void main(String[] args) {
        Point p = new Point(3, 4);
        System.out.println(p);                                        // (1)
        System.out.println(p.length());                               // (2)
        System.out.println(new Point(1).equals(new Point(1, 1)));     // (3)
        System.out.println(new Point(1) == new Point(1));             // (4)
        Tags a = new Tags(new String[]{"java"});
        Tags b = new Tags(new String[]{"java"});
        System.out.println(a.equals(b));                              // (5)
        a.values()[0] = "sửa rồi";
        System.out.println(Arrays.toString(a.values()));              // (6)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
Point[x=3, y=4]
5.0
true
false
false
[sửa rồi]
```

- (1) `toString` chỉ gồm các thành phần khai báo, không có `length()`.
- (3) `equals` so sánh theo giá trị. (4) `==` vẫn so sánh địa chỉ.
- (5) Record so sánh từng thành phần bằng `equals`, mà `equals` của mảng là so sánh địa chỉ.
- (6) Accessor trả về chính mảng bên trong, nên bên ngoài sửa được. Vì hai lý do này, tránh dùng mảng làm thành phần của record. Dùng `List` thay thế.
</details>

### 2. Sửa lỗi

Đơn hàng đã chốt nhưng số món vẫn thay đổi sau đó. Sửa trong record, không sửa `main`.

```java title="FrozenOrder.java"
import java.util.ArrayList;
import java.util.List;

public class FrozenOrder {
    record Order(String id, List<String> items) {
        Order {
            if (items.isEmpty()) throw new IllegalArgumentException("Đơn rỗng");
        }
    }

    public static void main(String[] args) {
        List<String> cart = new ArrayList<>(List.of("sách"));
        Order order = new Order("DH1", cart);
        cart.clear();                                  // khách xóa giỏ hàng sau khi đặt
        System.out.println(order.items() + " (mong đợi [sách])");
        try {
            order.items().add("quà lậu");
            System.out.println("Thêm được từ bên ngoài: " + order.items());
        } catch (UnsupportedOperationException e) {
            System.out.println("Không sửa được từ bên ngoài");
        }
    }
}
```

<details>
<summary>Lời giải</summary>

Record chỉ khóa tham chiếu, không khóa nội dung của list. `List.copyOf` vừa tách khỏi list gốc, vừa trả về list không sửa được. Chép **trước**, kiểm tra **sau**: nếu thread khác sửa list gốc giữa hai bước, dữ liệu đã kiểm tra vẫn là dữ liệu được lưu.

```java
Order {
    items = List.copyOf(items);
    if (items.isEmpty()) throw new IllegalArgumentException("Đơn rỗng");
}
```
</details>

### 3. Tự viết

Viết record `DateRange`: từ chối khi `from` sau `to`, có `contains(date)` và `overlaps(other)`. Cả hai đầu đều tính vào khoảng.

```java title="DateRangeDemo.java"
import java.time.LocalDate;

public class DateRangeDemo {
    record DateRange(LocalDate from, LocalDate to) {
        // TODO: thêm compact constructor để kiểm tra
        boolean contains(LocalDate d) { return false; }        // TODO
        boolean overlaps(DateRange o) { return false; }        // TODO
    }

    static LocalDate d(int day) { return LocalDate.of(2026, 1, day); }

    static boolean rejected(int from, int to) {
        try {
            new DateRange(d(from), d(to));
            return false;
        } catch (IllegalArgumentException e) {
            return true;
        }
    }

    public static void main(String[] args) {
        DateRange r = new DateRange(d(10), d(20));
        check("ngày ở giữa", true, r.contains(d(15)));
        check("ngày đầu", true, r.contains(d(10)));
        check("ngày cuối", true, r.contains(d(20)));
        check("ngày bên ngoài", false, r.contains(d(21)));
        check("chạm nhau một ngày", true, r.overlaps(new DateRange(d(20), d(25))));
        check("nằm trọn bên trong", true, r.overlaps(new DateRange(d(12), d(13))));
        check("tách rời", false, r.overlaps(new DateRange(d(21), d(25))));
        check("khoảng một ngày được nhận", false, rejected(5, 5));
        check("khoảng ngược bị từ chối", true, rejected(6, 5));
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- "Không trước `from` và không sau `to`" là cách viết `contains` tính cả hai đầu.
- Hai khoảng **không** giao nhau khi khoảng này bắt đầu sau khi khoảng kia kết thúc. Phủ định điều đó.
</details>

<details>
<summary>Lời giải</summary>

Nhờ compact constructor, mọi `DateRange` tồn tại đều hợp lệ, nên `contains` và `overlaps` không phải kiểm tra lại.

```java
DateRange {
    if (from.isAfter(to)) throw new IllegalArgumentException(from + " sau " + to);
}
boolean contains(LocalDate d) { return !d.isBefore(from) && !d.isAfter(to); }
boolean overlaps(DateRange o) { return !from.isAfter(o.to) && !o.from.isAfter(to); }
```
</details>

## Tóm tắt 30 giây

> Record là class `final` chỉ để chứa dữ liệu. Trình biên dịch tự sinh field `private final`, constructor, accessor, và `equals`/`hashCode`/`toString` theo giá trị. Dùng compact constructor để kiểm tra dữ liệu và copy phòng vệ, vì record chỉ immutable nông. Record rất hợp cho DTO và value object, nhưng không dùng làm JPA entity.

## Nguồn tham khảo

- [Jenkov: Java Record](https://jenkov.com/tutorials/java/record.html)
