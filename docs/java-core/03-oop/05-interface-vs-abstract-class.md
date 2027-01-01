---
title: Interface vs abstract class
description: So sánh interface và abstract class, default method, xung đột default method, khi nào dùng cái nào và cách kết hợp cả hai.
tags: [oop]
---

## Câu hỏi tự hỏi

- Interface và abstract class khác nhau thế nào?
- Từ Java 8, interface có default method rồi thì còn cần abstract class làm gì?
- Khi nào dùng interface, khi nào dùng abstract class?

## So sánh nhanh

| | Interface | Abstract class |
|---|---|---|
| Một class dùng được bao nhiêu | **Nhiều** (`implements A, B`) | **Một** (`extends`) |
| Trạng thái (field instance) | ❌ Chỉ có hằng `public static final` | ✅ Có field bất kỳ |
| Constructor | ❌ | ✅ |
| Method có thân | `default`, `static`, `private` (Java 8/9+) | ✅ Mọi loại |
| Mức truy cập của method | Mặc định `public` | Tùy ý |
| Ý nghĩa thiết kế | **"Làm được gì"** (can-do): `Comparable`, `Runnable` | **"Là gì"** (is-a) và dùng chung cài đặt |

## Default method có thay thế được abstract class không?

Không. Default method được thêm vào Java 8 chủ yếu để **mở rộng interface đã có mà không làm hỏng các class cài đặt cũ**. Ví dụ, `Collection` được thêm `stream()` và `removeIf()` mà mọi collection do người khác viết vẫn biên dịch được.

Nhưng interface **không có trạng thái** và **không có constructor**. Khi cần dữ liệu chung, logic khởi tạo, hay method `protected` cho lớp con, bạn vẫn cần abstract class.

### Xung đột default method

```java title="DefaultMethodConflictDemo.java"
public class DefaultMethodConflictDemo {
    interface Flyer   { default String move() { return "bay"; } }
    interface Swimmer { default String move() { return "bơi"; } }

    // Hai interface có default method trùng chữ ký: BẮT BUỘC phải override
    static class Duck implements Flyer, Swimmer {
        @Override
        public String move() {
            return Flyer.super.move() + " và " + Swimmer.super.move(); // chọn gọi bản của interface nào
        }
    }

    public static void main(String[] args) {
        System.out.println(new Duck().move()); // bay và bơi
    }
}
```

Quy tắc khi có xung đột:
1. **Class luôn thắng**: method trong class (hoặc lớp cha) được ưu tiên hơn default method của interface.
2. **Interface cụ thể hơn thắng**: nếu `B extends A` và cả hai có default method, bản của `B` được dùng.
3. Còn lại thì class phải tự override, như ví dụ trên.

## Kết hợp cả hai: cách làm của thư viện chuẩn

Không cần chọn một trong hai. Mẫu thiết kế phổ biến nhất là **interface định nghĩa hợp đồng, abstract class cung cấp phần cài đặt chung**:

```mermaid
flowchart TB
  Client["Code sử dụng<br/>(chỉ biết interface)"] --> I["interface List"]
  A["abstract class AbstractList<br/>(cài đặt sẵn phần chung)"] -. implements .-> I
  AL["ArrayList"] --> A
  LL["LinkedList (qua AbstractSequentialList)"] --> A
```

- Code dùng chỉ phụ thuộc `List`, nên đổi cài đặt thoải mái.
- Ai muốn viết một `List` mới thì kế thừa `AbstractList` để đỡ phải viết lại hàng chục method.
- Ai đã có lớp cha khác thì vẫn cài đặt `List` trực tiếp được.

Spring cũng làm vậy rất nhiều: interface `HandlerInterceptor` và các lớp `Abstract...` hỗ trợ đi kèm.

## Khi nào dùng cái nào?

**Dùng interface khi:**
- Định nghĩa một khả năng mà nhiều class không liên quan đều có thể có (`Comparable`, `Serializable`, `AutoCloseable`).
- Muốn tách hợp đồng khỏi cài đặt để dễ thay thế và dễ mock khi test. Đây là lựa chọn **mặc định**.
- Cần một class mang nhiều "vai trò" cùng lúc.

**Dùng abstract class khi:**
- Các lớp con có quan hệ "is-a" rõ ràng và **dùng chung trạng thái hoặc code**.
- Cần cố định khung thuật toán (Template Method).
- Cần constructor, field hoặc method `protected`.

:::caution[Bẫy thường gặp]
Đừng chỉ liệt kê khác biệt về cú pháp. Điều quan trọng hơn là khác biệt về **thiết kế**: interface là hợp đồng "làm được gì", cho phép đa kế thừa kiểu. Abstract class là "là gì", dùng chung cài đặt và trạng thái. Và cách tốt nhất thường là dùng cả hai cùng lúc.
:::

## Tự kiểm tra

<details>
<summary>Interface có kế thừa được interface khác không? Có kế thừa class được không?</summary>

Interface kế thừa được **nhiều** interface khác bằng `extends A, B`. Interface không kế thừa được class.
</details>

<details>
<summary>Functional interface là gì, và nó liên quan gì tới bài này?</summary>

Là interface có đúng **một** method trừu tượng (có thể có thêm default và static method), ví dụ `Runnable`, `Comparator`. Chỉ interface loại này mới dùng được với lambda. Đây là lý do interface trở nên quan trọng hơn nữa từ Java 8. Chi tiết ở phần 6.
</details>

## Thực hành

### 1. Đoán kết quả

Khi nhiều nơi cùng cung cấp `hello()`, bản nào được dùng?

```java title="WhoWins.java"
public class WhoWins {
    interface A { default String hello() { return "A"; } }
    interface B extends A { default String hello() { return "B"; } }
    static class Base { public String hello() { return "Base"; } }

    static class First extends Base implements B { }
    static class Second implements A, B { }
    static abstract class Empty implements A { public abstract String hello(); }
    static class Third extends Empty implements B {
        public String hello() { return "Third + " + B.super.hello(); }
    }

    public static void main(String[] args) {
        System.out.println(new First().hello());    // (1)
        System.out.println(new Second().hello());   // (2)
        System.out.println(new Third().hello());    // (3)
        A a = new First();
        System.out.println(a.hello());              // (4)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
Base
B
Third + B
Base
```

- (1) **Class luôn thắng interface**: method thừa kế từ `Base` được ưu tiên hơn mọi default method.
- (2) Cùng là interface thì bản **cụ thể hơn** thắng. `B` kế thừa `A` nên dùng bản của `B`, không bị coi là xung đột.
- (3) `Empty` khai báo lại `hello` là `abstract`, mà class thắng interface, nên `Third` bắt buộc phải tự viết. Vẫn gọi được bản của `B` bằng `B.super`.
- (4) Kiểu khai báo không ảnh hưởng, object thật là `First`.
</details>

### 2. Sửa lỗi

Thêm `Auditable` vào `Invoice` thì không biên dịch được. Sửa để `describe()` trả về cả hai thông tin.

```java title="InvoiceConflict.java"
public class InvoiceConflict {
    interface Printable { default String describe() { return "in được"; } }
    interface Auditable { default String describe() { return "có lịch sử"; } }

    static class Invoice implements Printable, Auditable { }

    public static void main(String[] args) {
        System.out.println(new Invoice().describe());
    }
}
```

<details>
<summary>Lời giải</summary>

Hai interface không liên quan gì nhau nên không bản nào cụ thể hơn. Trình biên dịch không tự chọn mà buộc bạn quyết định. Cú pháp `TenInterface.super.method()` gọi đúng bản của interface đó.

```java
static class Invoice implements Printable, Auditable {
    @Override public String describe() {
        return Printable.super.describe() + ", " + Auditable.super.describe();
    }
}
```
</details>

### 3. Tự viết

Viết interface `Notifier`: lớp cài đặt chỉ cần viết `send`. Interface cho sẵn `sendAll` (gửi nhiều người, trả về danh sách người gửi lỗi, không dừng giữa chừng) và `fallbackTo` (gửi lỗi thì chuyển sang kênh khác).

```java title="NotifierDemo.java"
import java.util.ArrayList;
import java.util.List;

public class NotifierDemo {
    interface Notifier {
        void send(String to, String message);

        default List<String> sendAll(List<String> people, String message) {
            return List.of();    // TODO
        }

        default Notifier fallbackTo(Notifier other) {
            return this;         // TODO
        }
    }

    public static void main(String[] args) {
        List<String> sent = new ArrayList<>();
        Notifier email = (to, m) -> {
            if (!to.contains("@")) throw new IllegalArgumentException("không phải email");
            sent.add("email:" + to);
        };
        Notifier sms = (to, m) -> sent.add("sms:" + to);

        check("người gửi lỗi", List.of("0912"), email.sendAll(List.of("a@x.com", "0912", "b@x.com"), "hi"));
        check("vẫn gửi cho người phía sau", List.of("email:a@x.com", "email:b@x.com"), sent);
        sent.clear();
        check("có dự phòng thì không ai lỗi", List.of(),
                email.fallbackTo(sms).sendAll(List.of("a@x.com", "0912"), "hi"));
        check("đúng kênh", List.of("email:a@x.com", "sms:0912"), sent);
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- `fallbackTo` trả về một `Notifier` mới. Vì interface chỉ có một method trừu tượng nên viết được bằng lambda.
- Trong lambda của default method, `send(...)` gọi tới object hiện tại.
</details>

<details>
<summary>Lời giải</summary>

Đây là thế mạnh của default method: mỗi kênh chỉ viết một method, nhưng dùng được đủ tính năng.

```java
default List<String> sendAll(List<String> people, String message) {
    List<String> failed = new ArrayList<>();
    for (String p : people) {
        try {
            send(p, message);
        } catch (RuntimeException e) {
            failed.add(p);
        }
    }
    return failed;
}

default Notifier fallbackTo(Notifier other) {
    return (to, message) -> {
        try {
            send(to, message);
        } catch (RuntimeException e) {
            other.send(to, message);
        }
    };
}
```
</details>

## Tóm tắt 30 giây

> Interface là hợp đồng "làm được gì": một class cài đặt được nhiều interface, interface không có trạng thái và constructor. Abstract class là "là gì": có field, constructor, method bất kỳ, nhưng mỗi class chỉ kế thừa được một. Default method giúp mở rộng interface mà không phá code cũ, nhưng không thay thế được abstract class. Cách làm tốt nhất là kết hợp: interface làm hợp đồng, abstract class cung cấp cài đặt chung, như `List` và `AbstractList`.

## Nguồn tham khảo

- [Jenkov: Java Interfaces](https://jenkov.com/tutorials/java/interfaces.html)
- [Jenkov: Java Interfaces vs. Abstract Classes](https://jenkov.com/tutorials/java/interfaces-vs-abstract-classes.html)
