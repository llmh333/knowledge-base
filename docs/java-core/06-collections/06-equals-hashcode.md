---
title: equals() và hashCode()
description: Hợp đồng của equals và hashCode, vì sao phải override cả hai, cách viết đúng, getClass hay instanceof, bẫy với JPA entity.
tags: [collections]
---

## Câu hỏi tự hỏi

- Tại sao override `equals()` thì phải override `hashCode()`?
- Hai object có `hashCode` bằng nhau thì có `equals` không? Ngược lại thì sao?
- Viết `equals` đúng như thế nào?
- Mặc định `equals` và `hashCode` của `Object` hoạt động thế nào?

## Mặc định của `Object`

- `equals` mặc định so sánh bằng `==`, tức là chỉ đúng khi **cùng một object**.
- `hashCode` mặc định trả về một số do JVM sinh ra cho từng object (không phải địa chỉ bộ nhớ như nhiều người lầm tưởng), nên hai object khác nhau thường có hash khác nhau.

Với các object mang ý nghĩa **giá trị** (`Money`, `Email`, `Point`...), ta muốn hai object có cùng nội dung được coi là bằng nhau, nên phải override.

## Hợp đồng của `equals`

1. **Phản xạ**: `x.equals(x)` luôn là `true`.
2. **Đối xứng**: `x.equals(y)` thì `y.equals(x)`.
3. **Bắc cầu**: `x.equals(y)` và `y.equals(z)` thì `x.equals(z)`.
4. **Nhất quán**: gọi nhiều lần cho cùng kết quả, nếu các object không bị sửa.
5. `x.equals(null)` luôn là `false`.

## Hợp đồng của `hashCode`

1. Hai object **`equals` nhau thì bắt buộc có `hashCode` bằng nhau.**
2. Hai object có `hashCode` bằng nhau thì **không nhất thiết** `equals` nhau (đó là collision, hoàn toàn được phép).
3. Gọi nhiều lần trên cùng object không bị sửa thì trả về cùng giá trị.

## Vì sao phải override cả hai?

`HashMap` và `HashSet` tìm phần tử theo hai bước: dùng `hashCode` để chọn **bucket**, rồi dùng `equals` để so sánh **trong bucket đó**. Nếu chỉ override `equals`, hai object "bằng nhau" có hash khác nhau, rơi vào hai bucket khác nhau, nên `equals` **không bao giờ được gọi**.

```java title="EqualsHashCodeDemo.java"
import java.util.HashSet;
import java.util.Objects;
import java.util.Set;

public class EqualsHashCodeDemo {
    // Chỉ override equals, quên hashCode
    static class BadEmail {
        final String value;
        BadEmail(String value) { this.value = value; }
        @Override public boolean equals(Object o) {
            return o instanceof BadEmail other && value.equals(other.value);
        }
    }

    // Override đúng cả hai
    static final class Email {
        private final String value;
        Email(String value) { this.value = value.toLowerCase(); }

        @Override
        public boolean equals(Object o) {
            if (this == o) return true;                     // cùng object: nhanh
            if (!(o instanceof Email other)) return false;  // khác kiểu hoặc null
            return value.equals(other.value);               // so sánh các field quan trọng
        }

        @Override
        public int hashCode() {
            return Objects.hash(value);                     // dùng ĐÚNG các field đã dùng trong equals
        }
    }

    record EmailRecord(String value) {}                     // record tự sinh cả hai, đúng chuẩn

    public static void main(String[] args) {
        Set<BadEmail> bad = new HashSet<>();
        bad.add(new BadEmail("an@x.com"));
        bad.add(new BadEmail("an@x.com"));
        System.out.println("BadEmail: " + bad.size());      // 2: bị trùng!

        Set<Email> good = new HashSet<>();
        good.add(new Email("an@x.com"));
        good.add(new Email("AN@x.com"));
        System.out.println("Email: " + good.size());        // 1

        Set<EmailRecord> rec = new HashSet<>();
        rec.add(new EmailRecord("an@x.com"));
        rec.add(new EmailRecord("an@x.com"));
        System.out.println("Record: " + rec.size());        // 1
    }
}
```

## `instanceof` hay `getClass()`?

```java
if (!(o instanceof Email other)) return false;          // cho phép lớp con bằng lớp cha
if (o == null || getClass() != o.getClass()) return false; // bắt buộc cùng class chính xác
```

- `instanceof` có thể **phá vỡ tính đối xứng** nếu lớp con override `equals` và thêm field mới: `parent.equals(child)` ra `true`, nhưng `child.equals(parent)` ra `false`.
- Cách an toàn: dùng `instanceof` và khai báo class là **`final`** (như `Email` ở trên), hoặc dùng `getClass()`.

:::caution[Bẫy: JPA entity]
- Với entity, Hibernate có thể trả về **proxy** (một lớp con được sinh ra lúc chạy) thay cho object thật. Khi đó `getClass()` khác nhau dù cùng một bản ghi, nên `equals` dùng `getClass()` sẽ sai.
- So sánh theo `id` được sinh tự động cũng có vấn đề: trước khi `save`, `id` là `null`. Một entity mới được thêm vào `HashSet`, rồi sau khi lưu thì `id` (và `hashCode`) thay đổi, khiến entity bị "lạc" trong set.
- Cách thường dùng: so sánh theo business key bất biến (ví dụ `email`, mã sản phẩm), hoặc so sánh theo `id` nhưng cho `hashCode` trả về một hằng số theo class (`getClass().hashCode()`).
:::

## Viết equals/hashCode: cách nào?

1. **Dùng `record`** nếu được: trình biên dịch tự sinh đúng chuẩn.
2. Để IDE sinh code (IntelliJ: Generate → equals() and hashCode()), hoặc dùng Lombok `@EqualsAndHashCode`.
3. Tự viết thì dùng `Objects.equals(a, b)` (an toàn với `null`) và `Objects.hash(...)`.

## Tự kiểm tra

<details>
<summary>hashCode() luôn trả về 1 có vi phạm hợp đồng không?</summary>

Không vi phạm: object `equals` nhau vẫn có hash bằng nhau. Nhưng mọi phần tử rơi vào cùng một bucket, nên `HashMap` thoái hóa thành danh sách hoặc cây và chậm hẳn đi. Hợp lệ nhưng rất tệ về hiệu năng.
</details>

<details>
<summary>Dùng một field có thể thay đổi để tính hashCode thì có vấn đề gì?</summary>

Nếu field đó bị sửa khi object đang nằm trong `HashSet` hoặc làm key của `HashMap`, hash thay đổi và object bị "lạc" ở bucket cũ: không tìm thấy, không xóa được. Nên tính `hashCode` từ các field không đổi.
</details>

## Thực hành

### 1. Đoán kết quả



```java title="ContainsPredict.java"
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;

public class ContainsPredict {
    static class OnlyEquals {
        final int id;
        OnlyEquals(int id) { this.id = id; }
        @Override public boolean equals(Object o) { return o instanceof OnlyEquals x && x.id == id; }
    }
    static class SameHash {
        final int id;
        SameHash(int id) { this.id = id; }
        @Override public int hashCode() { return 1; }
    }

    public static void main(String[] args) {
        List<Object> list = new ArrayList<>(List.of(new OnlyEquals(1), new SameHash(1)));
        System.out.println(list.contains(new OnlyEquals(1)));          // (1)
        System.out.println(list.contains(new SameHash(1)));            // (2)
        Set<Object> set = new HashSet<>();
        set.add(new SameHash(1));
        set.add(new SameHash(1));
        System.out.println(set.size());                                // (3)
        OnlyEquals a = new OnlyEquals(5);
        System.out.println(a.equals(null));                            // (4)
        System.out.println(Objects.equals(null, null));                // (5)
        System.out.println(List.of(1, 2).hashCode() == List.of(2, 1).hashCode()); // (6)
        System.out.println(Set.of(1, 2).hashCode() == Set.of(2, 1).hashCode());   // (7)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
true
false
2
false
true
false
true
```

- (1) `List.contains` chỉ dùng `equals`, không cần `hashCode`. Vì vậy lỗi thiếu `hashCode` thường bị bỏ sót cho tới khi dùng `HashSet`.
- (2), (3) Cùng `hashCode` không có nghĩa là bằng nhau. Không override `equals` thì so sánh địa chỉ.
- (4) `instanceof` trả về `false` với `null`, nên không cần kiểm tra riêng.
- (6) `List` tính hash có xét thứ tự. (7) `Set` thì không, vì hai set cùng phần tử phải bằng nhau.
</details>

### 2. Sửa lỗi

Đã viết cả `equals` lẫn `hashCode` nhưng `contains` vẫn trả về `false`.

```java title="PointBug.java"
import java.util.HashSet;
import java.util.Objects;
import java.util.Set;

public class PointBug {
    static class Point {
        final int x, y;
        Point(int x, int y) { this.x = x; this.y = y; }

        public boolean equals(Point other) {
            return x == other.x && y == other.y;
        }
        @Override public int hashCode() { return Objects.hash(x, y); }
    }

    public static void main(String[] args) {
        Set<Point> set = new HashSet<>();
        set.add(new Point(1, 2));
        System.out.println("equals gọi trực tiếp: " + new Point(1, 2).equals(new Point(1, 2)));
        System.out.println("contains: " + set.contains(new Point(1, 2)) + " (mong đợi true)");
    }
}
```

<details>
<summary>Lời giải</summary>

`equals(Point)` là **overload**, không phải override. Gọi trực tiếp thì đúng, nhưng `HashSet` gọi `equals(Object)`, tức là bản gốc của `Object`. Luôn ghi `@Override`: nếu chữ ký sai, trình biên dịch sẽ báo ngay.

```java
@Override public boolean equals(Object o) {
    return o instanceof Point other && x == other.x && y == other.y;
}
```
</details>

### 3. Tự viết

Viết `equals` và `hashCode` cho `Money`. Hai số tiền bằng nhau khi cùng giá trị và cùng loại tiền, `10.0 USD` bằng `10.00 usd`.

```java title="MoneyEquality.java"
import java.math.BigDecimal;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;

public class MoneyEquality {
    static final class Money {
        private final BigDecimal amount;
        private final String currency;

        Money(String amount, String currency) {
            this.amount = new BigDecimal(amount);       // TODO: có cần chuẩn hóa không?
            this.currency = currency;
        }
        // TODO: equals và hashCode
    }

    public static void main(String[] args) {
        Money a = new Money("10.0", "USD"), b = new Money("10.00", "usd"), c = new Money("10", "USD");
        check("phản xạ", true, a.equals(a));
        check("bằng nhau dù khác số chữ số 0", true, a.equals(b));
        check("đối xứng", true, b.equals(a));
        check("bắc cầu", true, b.equals(c) && a.equals(c));
        check("bằng nhau thì cùng hashCode", true, a.hashCode() == b.hashCode() && b.hashCode() == c.hashCode());
        check("khác loại tiền", false, a.equals(new Money("10", "EUR")));
        check("so với null", false, a.equals(null));
        check("so với kiểu khác", false, a.equals("10 USD"));
        check("bỏ trùng trong HashSet", 1, new HashSet<>(List.of(a, b, c)).size());
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- `BigDecimal.equals` coi `10.0` và `10.00` là khác nhau. `stripTrailingZeros()` đưa về cùng một dạng.
- Chuẩn hóa trong constructor thì `equals` và `hashCode` đều đơn giản.
</details>

<details>
<summary>Lời giải</summary>

Nếu dùng `compareTo` trong `equals` mà vẫn tính `hashCode` từ số chưa chuẩn hóa, hai object bằng nhau sẽ khác `hashCode`, vi phạm hợp đồng.

```java
this.amount = new BigDecimal(amount).stripTrailingZeros();
this.currency = currency.toUpperCase();

@Override public boolean equals(Object o) {
    return o instanceof Money m && amount.equals(m.amount) && currency.equals(m.currency);
}
@Override public int hashCode() { return Objects.hash(amount, currency); }
```
</details>

## Tóm tắt 30 giây

> Mặc định `equals` so sánh bằng `==`. Override `equals` để so sánh theo nội dung thì bắt buộc override `hashCode`, vì `HashMap`/`HashSet` dùng `hashCode` để chọn bucket trước rồi mới gọi `equals`. Hợp đồng: `equals` nhau thì `hashCode` phải bằng nhau, còn hash bằng nhau thì chưa chắc `equals`. Dùng cùng một tập field cho cả hai method, ưu tiên field bất biến, và dùng `record` khi có thể.

## Nguồn tham khảo

- [Jenkov: Java hashCode() and equals()](https://jenkov.com/tutorials/java-collections/hashcode-equals.html)
