---
title: Tính đa hình (Polymorphism)
sidebar_label: Đa hình
description: Đa hình lúc biên dịch và lúc chạy, dynamic dispatch, lập trình theo interface, thay if/else bằng đa hình.
tags: [oop, interview]
---

## Câu hỏi phỏng vấn thường gặp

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

:::caution[Bẫy phỏng vấn]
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

## Tóm tắt 30 giây

> Đa hình là cùng một lời gọi nhưng hành vi khác nhau tùy object thật. Đa hình lúc biên dịch là overloading, chọn theo kiểu khai báo. Đa hình lúc chạy là overriding, JVM dùng dynamic dispatch để gọi method của class thật. Nhờ đa hình, ta lập trình theo interface, thay chuỗi if/else bằng các class cài đặt riêng, và Spring có thể inject hay bọc proxy quanh bean.

## Nguồn tham khảo

- [Jenkov: Java Inheritance](https://jenkov.com/tutorials/java/inheritance.html)
- [Jenkov: Java Interfaces](https://jenkov.com/tutorials/java/interfaces.html)
- [Jenkov: Java instanceof operator](https://jenkov.com/tutorials/java/instanceof.html)
