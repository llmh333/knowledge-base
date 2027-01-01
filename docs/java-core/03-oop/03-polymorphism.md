---
title: Tính đa hình (Polymorphism)
sidebar_label: Đa hình
description: Đa hình lúc biên dịch và lúc chạy, dynamic dispatch, lập trình theo interface, thay if/else bằng đa hình.
tags: [oop]
---

## Câu hỏi tự hỏi

- Đa hình là gì? Có mấy loại?
- JVM làm sao biết phải gọi method của class nào lúc chạy?
- Cho ví dụ đa hình trong dự án thực tế.

## Bản chất: một lời gọi, nhiều cách thực thi

Đa hình (nghĩa đen: "nhiều hình dạng") là khả năng **cùng một lời gọi method** nhưng **hành vi khác nhau** tùy vào object thật đứng sau. Code gọi chỉ cần biết kiểu chung (lớp cha hoặc interface), không cần biết object cụ thể là gì.

Java có hai loại đa hình:

| | Compile-time (tĩnh) | Runtime (động) |
|---|---|---|
| Cơ chế | **Overloading** | **Overriding** |
| Quyết định dựa vào | Kiểu **khai báo** của biến và đối số | Kiểu **thật** của object |
| Thời điểm | Lúc biên dịch | Lúc chạy |

Khi nói "đa hình" trong OOP, người ta thường muốn nói **đa hình lúc chạy**.

## Dynamic dispatch: JVM chọn method thế nào?

```java title="PolymorphismDemo.java"
import java.util.List;

public class PolymorphismDemo {
    interface PaymentMethod {
        long fee(long amount);
        default String name() { return getClass().getSimpleName(); }
    }

    static class Cash implements PaymentMethod {
        public long fee(long amount) { return 0; }
    }
    static class CreditCard implements PaymentMethod {
        public long fee(long amount) { return amount * 2 / 100; }       // phí 2%
    }
    static class EWallet implements PaymentMethod {
        public long fee(long amount) { return Math.min(amount / 100, 5_000); } // 1%, tối đa 5.000
    }

    // Đa hình compile-time: overloading, chọn theo kiểu KHAI BÁO
    static String describe(Object o)        { return "Object"; }
    static String describe(PaymentMethod p) { return "PaymentMethod"; }

    public static void main(String[] args) {
        List<PaymentMethod> methods = List.of(new Cash(), new CreditCard(), new EWallet());
        for (PaymentMethod m : methods) {
            // Cùng một dòng code, JVM gọi fee() của class thật của từng object
            System.out.println(m.name() + ": " + m.fee(1_000_000));
        }

        Object o = new Cash();
        System.out.println(describe(o));               // "Object": biến khai báo là Object
        System.out.println(describe((PaymentMethod) o)); // "PaymentMethod"
    }
}
```

Lúc biên dịch, trình biên dịch chỉ kiểm tra `PaymentMethod` **có** method `fee` hay không. Lúc chạy, JVM nhìn vào **class thật** của object (mỗi object biết class của mình) rồi tìm method `fee` theo thứ tự: class đó trước, không có thì lên lớp cha. Để nhanh, mỗi class có sẵn một **bảng method ảo** (vtable) ánh xạ method tới cách cài đặt cụ thể. Cơ chế này gọi là **dynamic dispatch** (hay late binding).

Method `private`, `static`, `final` và constructor **không** dùng dynamic dispatch, vì chúng không thể bị override. Trình biên dịch biết chắc sẽ gọi method nào ngay lúc biên dịch.

## Đa hình trong dự án thực tế

### Thay chuỗi if/else bằng đa hình

```java
// ❌ Thêm một phương thức thanh toán mới phải sửa hàm này (và mọi hàm có switch tương tự)
long fee(String type, long amount) {
    switch (type) {
        case "CASH": return 0;
        case "CARD": return amount * 2 / 100;
        default: throw new IllegalArgumentException();
    }
}

// ✅ Thêm phương thức mới chỉ cần thêm một class cài đặt PaymentMethod, không sửa code cũ
long fee(PaymentMethod method, long amount) { return method.fee(amount); }
```

Đây chính là nguyên tắc **Open/Closed** trong SOLID: mở để mở rộng, đóng để sửa đổi.

### Lập trình theo interface

```java
List<String> names = new ArrayList<>();       // khai báo bằng interface
// Muốn đổi sang LinkedList chỉ cần sửa đúng một chỗ khởi tạo
```

### Trong Spring

Bạn inject `PaymentService` (interface), còn Spring quyết định đưa vào class cài đặt nào. Đổi cài đặt (ví dụ dùng bản giả lập khi test) mà không phải sửa code dùng nó. Ngay cả `@Transactional` cũng chạy được nhờ đa hình: Spring đưa cho bạn một **proxy** có cùng kiểu với bean thật, proxy mở transaction rồi mới gọi tới bean thật.

:::caution[Bẫy thường gặp]
- **Field và method static không có đa hình**: chúng được chọn theo kiểu khai báo của biến, không theo object thật.
- **Overload với `null`**: gọi `describe(null)` khi có cả `describe(Object)` và `describe(String)` sẽ chọn bản **cụ thể nhất** (`String`). Nếu có hai bản cụ thể ngang nhau, ví dụ `String` và `Integer`, trình biên dịch báo lỗi mơ hồ (ambiguous).
:::

## Tự kiểm tra

<details>
<summary>Animal a = new Dog(); a.fetch(); có biên dịch được không, biết rằng fetch() chỉ có trong Dog?</summary>

Không. Trình biên dịch chỉ nhìn kiểu khai báo `Animal`, mà `Animal` không có `fetch()`. Muốn gọi phải downcast: `if (a instanceof Dog d) d.fetch();`.
</details>

<details>
<summary>Đa hình giúp gì cho việc viết unit test?</summary>

Code phụ thuộc vào interface thì khi test có thể truyền vào một bản cài đặt giả (mock, stub) thay cho bản thật gọi database hoặc gọi API ngoài. Mockito tạo mock chính là bằng cách sinh ra một class cài đặt hoặc kế thừa kiểu cần mock, tức là dựa vào đa hình.
</details>

## Thực hành

### 1. Đoán kết quả



```java title="DispatchPredict.java"
public class DispatchPredict {
    static class Animal {
        String greet(Animal other) { return "Animal chào Animal"; }
    }
    static class Cat extends Animal {
        @Override String greet(Animal other) { return "Cat chào Animal"; }
        String greet(Cat other) { return "Cat chào Cat"; }
    }

    public static void main(String[] args) {
        Animal a = new Animal();
        Animal hidden = new Cat();
        Cat cat = new Cat();
        System.out.println(a.greet(cat));           // (1)
        System.out.println(hidden.greet(a));        // (2)
        System.out.println(hidden.greet(cat));      // (3)
        System.out.println(cat.greet(hidden));      // (4)
        System.out.println(cat.greet(cat));         // (5)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
Animal chào Animal
Cat chào Animal
Cat chào Animal
Cat chào Animal
Cat chào Cat
```

Làm hai bước: lúc **biên dịch** chọn chữ ký theo kiểu khai báo, lúc **chạy** chọn bản cài đặt theo object thật của đối tượng đứng trước dấu chấm.

- (3) `hidden` khai báo là `Animal`, mà `Animal` chỉ có `greet(Animal)`. Chữ ký đã chốt là `greet(Animal)`, lúc chạy dùng bản của `Cat`. Bản `greet(Cat)` không được xét tới.
- (4) Tham số `hidden` khai báo là `Animal`, nên chọn `greet(Animal)` dù object thật là `Cat`.
- (5) Cả hai đều khai báo là `Cat`, nên chọn bản cụ thể nhất.
</details>

### 2. Sửa lỗi

Cửa hàng thêm hình thức giao `Drone`, chương trình vẫn biên dịch nhưng giao hàng miễn phí. Sửa để lỗi kiểu này bị trình biên dịch phát hiện.

```java title="ShippingBug.java"
import java.util.List;

public class ShippingBug {
    interface Shipping { }
    record Standard() implements Shipping { }
    record Express() implements Shipping { }
    record Drone() implements Shipping { }

    static int fee(Shipping s) {
        if (s instanceof Standard) return 20_000;
        if (s instanceof Express) return 50_000;
        return 0;
    }

    public static void main(String[] args) {
        for (Shipping s : List.of(new Standard(), new Express(), new Drone())) {
            System.out.println(s + ": " + fee(s));
        }
    }
}
```

<details>
<summary>Lời giải</summary>

Chuỗi `if instanceof` có nhánh cuối `return 0` nên loại mới bị bỏ quên trong im lặng. Khi `fee()` là method của interface, class mới không cài đặt thì không biên dịch được.

Cách khác: khai báo `sealed interface Shipping` rồi dùng `switch` không có `default`. Hợp khi bạn muốn gom logic vào một chỗ và danh sách loại là cố định.

```java
interface Shipping { int fee(); }
record Standard() implements Shipping { public int fee() { return 20_000; } }
record Express() implements Shipping { public int fee() { return 50_000; } }
record Drone() implements Shipping { public int fee() { return 90_000; } }

static int fee(Shipping s) { return s.fee(); }
```
</details>

### 3. Tự viết

Viết ba khuyến mãi cùng cài `Promotion`, và `bestPrice` chọn giá thấp nhất cho khách. Giá không bao giờ dưới 0.

```java title="PromotionDemo.java"
import java.util.List;

public class PromotionDemo {
    interface Promotion { long apply(long price); }

    // TODO: sửa ba class
    record PercentOff(int percent) implements Promotion {
        public long apply(long price) { return price; }
    }
    record AmountOff(long amount) implements Promotion {
        public long apply(long price) { return price; }
    }
    /** Chỉ áp dụng khuyến mãi bên trong khi giá từ min trở lên. */
    record OnlyAbove(long min, Promotion inner) implements Promotion {
        public long apply(long price) { return price; }
    }

    static long bestPrice(long price, List<Promotion> promotions) { return price; }

    public static void main(String[] args) {
        check("giảm 10%", 90_000L, new PercentOff(10).apply(100_000));
        check("giảm tiền không xuống dưới 0", 0L, new AmountOff(50_000).apply(30_000));
        Promotion big = new OnlyAbove(200_000, new AmountOff(80_000));
        check("chưa đủ điều kiện", 100_000L, big.apply(100_000));
        check("đủ điều kiện", 120_000L, big.apply(200_000));
        List<Promotion> all = List.of(new PercentOff(10), new AmountOff(15_000), big);
        check("giá tốt nhất cho đơn nhỏ", 85_000L, bestPrice(100_000, all));
        check("giá tốt nhất cho đơn lớn", 220_000L, bestPrice(300_000, all));
        check("không có khuyến mãi", 100_000L, bestPrice(100_000, List.of()));
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- `OnlyAbove` không cần biết bên trong là loại nào, chỉ gọi `inner.apply`.
- `bestPrice` không được có `instanceof`.
</details>

<details>
<summary>Lời giải</summary>

Thêm khuyến mãi mới chỉ cần viết thêm một class. `bestPrice` không phải sửa dòng nào.

```java
record PercentOff(int percent) implements Promotion {
    public long apply(long price) { return price - price * percent / 100; }
}
record AmountOff(long amount) implements Promotion {
    public long apply(long price) { return Math.max(0, price - amount); }
}
/** Chỉ áp dụng khuyến mãi bên trong khi giá từ min trở lên. */
record OnlyAbove(long min, Promotion inner) implements Promotion {
    public long apply(long price) { return price >= min ? inner.apply(price) : price; }
}

static long bestPrice(long price, List<Promotion> promotions) {
    long best = price;
    for (Promotion p : promotions) best = Math.min(best, p.apply(price));
    return best;
}
```
</details>

## Tóm tắt 30 giây

> Đa hình là cùng một lời gọi nhưng hành vi khác nhau tùy object thật. Đa hình lúc biên dịch là overloading, chọn theo kiểu khai báo. Đa hình lúc chạy là overriding, JVM dùng dynamic dispatch để gọi method của class thật. Nhờ đa hình, ta lập trình theo interface, thay chuỗi if/else bằng các class cài đặt riêng, và Spring có thể inject hay bọc proxy quanh bean.

## Nguồn tham khảo

- [Jenkov: Java Inheritance](https://jenkov.com/tutorials/java/inheritance.html)
- [Jenkov: Java Interfaces](https://jenkov.com/tutorials/java/interfaces.html)
- [Jenkov: Java instanceof operator](https://jenkov.com/tutorials/java/instanceof.html)
