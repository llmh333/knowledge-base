---
title: "Luồng điều khiển: if, switch, vòng lặp"
sidebar_label: Luồng điều khiển
description: if và toán tử ba ngôi, switch truyền thống và switch expression, pattern matching với instanceof, for, for-each, while, break và continue.
tags: [java-core, interview]
---

## Câu hỏi phỏng vấn thường gặp

- `switch` nhận những kiểu dữ liệu nào? Quên `break` thì chuyện gì xảy ra?
- Switch expression (Java 14+) khác `switch` truyền thống thế nào?
- Pattern matching với `instanceof` là gì?
- Có xóa phần tử khỏi list trong vòng for-each được không?

## `if` và toán tử ba ngôi

```java
String level = score >= 8 ? "Giỏi" : score >= 5 ? "Đạt" : "Chưa đạt";
```

Toán tử ba ngôi `điều kiện ? a : b` là một **biểu thức** (trả về giá trị), còn `if` là một **câu lệnh**. Dùng ba ngôi cho phép gán đơn giản. Lồng nhiều tầng thì nên quay về `if` cho dễ đọc.

:::caution[Bẫy: ba ngôi và unboxing]
```java
Integer cached = null;
Integer value = flag ? cached : 0; // NullPointerException khi flag = true!
```
Vì một vế là `int` (số `0`), cả biểu thức có kiểu `int`, nên `cached` bị unboxing. Unboxing `null` thì ném NPE.
:::

## `switch`: từ câu lệnh đến biểu thức

`switch` nhận `byte`, `short`, `char`, `int` (và wrapper tương ứng), `String`, `enum`, và từ Java 21 nhận **mọi kiểu object** với pattern matching.

### Switch truyền thống và lỗi "fall-through"

```java
switch (day) {
    case "SAT":
    case "SUN":
        System.out.println("Cuối tuần");
        break;               // quên break thì chạy tiếp xuống case bên dưới
    default:
        System.out.println("Ngày thường");
}
```

### Switch expression (Java 14+)

Dùng mũi tên `->`: **không có fall-through**, **trả về giá trị**, và trình biên dịch bắt buộc phải xử lý hết các trường hợp.

```java title="SwitchDemo.java"
public class SwitchDemo {
    enum Day { MON, TUE, WED, THU, FRI, SAT, SUN }

    sealed interface Shape permits Circle, Square {}
    record Circle(double r) implements Shape {}
    record Square(double side) implements Shape {}

    public static void main(String[] args) {
        Day day = Day.SAT;
        String type = switch (day) {
            case SAT, SUN -> "Cuối tuần";       // nhiều giá trị trong một case
            case MON, TUE, WED, THU, FRI -> {
                String s = "Ngày thường";
                yield s;                         // yield: trả giá trị từ một khối lệnh
            }
        };                                       // không cần default: đã xử lý đủ mọi giá trị của enum
        System.out.println(type);

        // Java 21: switch với pattern matching trên kiểu
        Shape shape = new Circle(2);
        double area = switch (shape) {
            case Circle c -> Math.PI * c.r() * c.r();
            case Square s -> s.side() * s.side();
        };                                       // sealed interface: trình biên dịch biết chỉ có 2 loại
        System.out.printf("Diện tích: %.2f%n", area);
    }
}
```

:::caution[Bẫy: switch với String null]
`switch` trên một `String` hoặc `enum` có giá trị `null` sẽ ném `NullPointerException`, trừ khi (từ Java 21) bạn viết `case null`.
:::

## `instanceof` và pattern matching

`instanceof` kiểm tra một object có phải là thể hiện của một kiểu (class, lớp con, interface) hay không. `null instanceof X` luôn là `false`.

```java
// Trước Java 16: kiểm tra rồi ép kiểu, lặp lại tên kiểu
if (obj instanceof String) {
    String s = (String) obj;
    System.out.println(s.length());
}

// Java 16+: pattern matching, vừa kiểm tra vừa khai báo biến
if (obj instanceof String s && !s.isEmpty()) {
    System.out.println(s.length());
}
```

## Vòng lặp

| Vòng lặp | Dùng khi |
|---|---|
| `for (int i = 0; i < n; i++)` | Cần chỉ số, hoặc duyệt theo bước nhảy hoặc ngược chiều |
| `for (T item : collection)` | Chỉ cần đọc lần lượt từng phần tử (mảng hoặc `Iterable`) |
| `while (điều kiện)` | Chưa biết trước số lần lặp |
| `do { } while (điều kiện)` | Thân vòng lặp chạy **ít nhất một lần** |

`break` thoát khỏi vòng lặp, `continue` bỏ qua phần còn lại của vòng hiện tại. Với vòng lồng nhau, có thể gắn **nhãn** để thoát cả vòng ngoài:

```java
outer:
for (int[] row : matrix) {
    for (int v : row) {
        if (v < 0) break outer;   // thoát luôn cả vòng ngoài
    }
}
```

### Xóa phần tử khi đang duyệt

```java title="RemoveWhileIteratingDemo.java"
import java.util.ArrayList;
import java.util.ConcurrentModificationException;
import java.util.Iterator;
import java.util.List;

public class RemoveWhileIteratingDemo {
    public static void main(String[] args) {
        List<Integer> nums = new ArrayList<>(List.of(1, 2, 3, 4, 5, 6));
        try {
            for (Integer n : nums) {
                if (n % 2 == 0) nums.remove(n);   // sửa list trong lúc for-each đang duyệt
            }
        } catch (ConcurrentModificationException e) {
            System.out.println("Lỗi ConcurrentModificationException");
        }

        List<Integer> a = new ArrayList<>(List.of(1, 2, 3, 4, 5, 6));
        Iterator<Integer> it = a.iterator();
        while (it.hasNext()) {
            if (it.next() % 2 == 0) it.remove();  // cách 1: xóa qua Iterator
        }
        System.out.println(a);                    // [1, 3, 5]

        List<Integer> b = new ArrayList<>(List.of(1, 2, 3, 4, 5, 6));
        b.removeIf(n -> n % 2 == 0);              // cách 2 (gọn nhất): removeIf, Java 8+
        System.out.println(b);                    // [1, 3, 5]
    }
}
```

For-each thực chất được biên dịch thành vòng lặp dùng `Iterator`. Iterator của `ArrayList` theo dõi một bộ đếm số lần chỉnh sửa (`modCount`). Nếu list bị sửa trực tiếp mà không thông qua iterator, lần gọi `next()` tiếp theo sẽ ném `ConcurrentModificationException`. Đây là cơ chế **fail-fast**.

## Tự kiểm tra

<details>
<summary>Switch truyền thống không có break và switch expression dùng mũi tên khác nhau thế nào khi khớp case đầu tiên?</summary>

Switch truyền thống không có `break` sẽ chạy tiếp toàn bộ các case bên dưới (fall-through). Switch dùng mũi tên chỉ chạy đúng nhánh khớp, không bao giờ fall-through.
</details>

<details>
<summary>Biến khai báo trong phần khởi tạo của vòng for (for (int i = 0; ...)) dùng được sau vòng lặp không?</summary>

Không. Phạm vi của `i` chỉ nằm trong vòng lặp. Muốn dùng sau vòng lặp thì phải khai báo `i` bên ngoài.
</details>

<details>
<summary>Tại sao đôi khi xóa phần tử trong for-each lại không ném lỗi?</summary>

Nếu phần tử bị xóa nằm ở vị trí **áp chót**, sau khi xóa `hasNext()` trả về `false` (vì con trỏ đã bằng kích thước mới), vòng lặp dừng luôn mà không gọi `next()`, nên không có lỗi. Code vẫn sai, chỉ là lỗi bị che đi.
</details>

## Tóm tắt 30 giây

> Switch truyền thống dễ lỗi fall-through khi quên `break`. Switch expression dùng `->` thì trả về giá trị, không fall-through và bắt phải xử lý đủ trường hợp. Từ Java 21 switch còn hỗ trợ pattern matching theo kiểu. `instanceof` có pattern matching để kiểm tra và ép kiểu trong một bước. Không được sửa collection trong for-each: dùng `Iterator.remove()` hoặc `removeIf`.

## Nguồn tham khảo

- [Jenkov: Java if statements](https://jenkov.com/tutorials/java/if.html)
- [Jenkov: Java Ternary Operator](https://jenkov.com/tutorials/java/ternary-operator.html)
- [Jenkov: Java switch Statements](https://jenkov.com/tutorials/java/switch.html)
- [Jenkov: Java instanceof operator](https://jenkov.com/tutorials/java/instanceof.html)
- [Jenkov: Java for Loops](https://jenkov.com/tutorials/java/for.html)
- [Jenkov: Java while Loops](https://jenkov.com/tutorials/java/while.html)
