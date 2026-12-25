---
title: Interface vs abstract class
description: So sánh interface và abstract class, default method, xung đột default method, khi nào dùng cái nào và cách kết hợp cả hai.
tags: [oop, interview]
---

## Câu hỏi phỏng vấn thường gặp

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

:::caution[Bẫy phỏng vấn]
Đừng chỉ liệt kê khác biệt về cú pháp. Người phỏng vấn muốn nghe khác biệt về **thiết kế**: interface là hợp đồng "làm được gì", cho phép đa kế thừa kiểu. Abstract class là "là gì", dùng chung cài đặt và trạng thái. Và cách tốt nhất thường là dùng cả hai cùng lúc.
:::

## Tự kiểm tra

<details>
<summary>Interface có kế thừa được interface khác không? Có kế thừa class được không?</summary>

Interface kế thừa được **nhiều** interface khác bằng `extends A, B`. Interface không kế thừa được class.
</details>

<details>
<summary>Functional interface là gì, và nó liên quan gì tới bài này?</summary>

Là interface có đúng **một** method trừu tượng (có thể có thêm default và static method), ví dụ `Runnable`, `Comparator`. Chỉ interface loại này mới dùng được với lambda. Đây là lý do interface trở nên quan trọng hơn nữa từ Java 8. Chi tiết ở giai đoạn 6.
</details>

## Tóm tắt 30 giây

> Interface là hợp đồng "làm được gì": một class cài đặt được nhiều interface, interface không có trạng thái và constructor. Abstract class là "là gì": có field, constructor, method bất kỳ, nhưng mỗi class chỉ kế thừa được một. Default method giúp mở rộng interface mà không phá code cũ, nhưng không thay thế được abstract class. Cách làm tốt nhất là kết hợp: interface làm hợp đồng, abstract class cung cấp cài đặt chung, như `List` và `AbstractList`.

## Nguồn tham khảo

- [Jenkov: Java Interfaces](https://jenkov.com/tutorials/java/interfaces.html)
- [Jenkov: Java Interfaces vs. Abstract Classes](https://jenkov.com/tutorials/java/interfaces-vs-abstract-classes.html)
