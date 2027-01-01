---
title: "Luồng điều khiển: if, switch, vòng lặp"
sidebar_label: Luồng điều khiển
description: if và toán tử ba ngôi, switch truyền thống và switch expression, pattern matching với instanceof, for, for-each, while, break và continue.
tags: [java-core]
---

## Câu hỏi tự hỏi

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

## Thực hành

### 1. Đoán kết quả



```java title="FlowPredict.java"
public class FlowPredict {
    public static void main(String[] args) {
        int level = 2;
        switch (level) {
            case 1: System.out.print("một ");
            case 2: System.out.print("hai ");
            case 3: System.out.print("ba ");
                break;
            default: System.out.print("khác ");
        }
        System.out.println();                            // (1)

        outer:
        for (int i = 1; i <= 3; i++) {
            for (int j = 1; j <= 3; j++) {
                if (j == 2) continue outer;
                if (i == 3) break outer;
                System.out.print(i + "" + j + " ");
            }
        }
        System.out.println();                            // (2)

        int n = 0;
        do { n++; } while (n > 5);
        System.out.println(n);                           // (3)

        Object o = "xin chào";
        if (o instanceof String s && s.length() > 3) System.out.println(s.length()); // (4)

        boolean flag = true;
        System.out.println(flag ? 1 : 2.0);              // (5)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
hai ba 
11 21 
1
8
1.0
```

- (1) Khớp `case 2` rồi chạy tiếp xuống `case 3` vì không có `break`.
- (2) `continue outer` bỏ phần còn lại của vòng trong và sang `i` kế tiếp. Khi `i = 3`, `break outer` thoát hẳn.
- (3) `do-while` luôn chạy thân ít nhất một lần, rồi mới kiểm tra điều kiện.
- (4) Chuỗi có 8 ký tự, tính cả dấu cách.
- (5) Hai vế là `int` và `double` nên cả biểu thức có kiểu `double`.
</details>

### 2. Sửa lỗi

Xóa mọi số âm khỏi danh sách, nhưng vẫn còn sót. Tìm lý do và sửa, vẫn dùng vòng lặp theo chỉ số.

```java title="RemoveNegatives.java"
import java.util.ArrayList;
import java.util.List;

public class RemoveNegatives {
    public static void main(String[] args) {
        List<Integer> nums = new ArrayList<>(List.of(3, -1, -2, 5, -4, -6));
        for (int i = 0; i < nums.size(); i++) {
            if (nums.get(i) < 0) nums.remove(i);
        }
        System.out.println(nums + " (mong đợi [3, 5])");
    }
}
```

<details>
<summary>Lời giải</summary>

Khi xóa phần tử `i`, các phần tử phía sau dồn lên một vị trí, rồi `i++` nhảy qua phần tử vừa dồn vào. Hai số âm đứng cạnh nhau thì số thứ hai bị bỏ sót. Duyệt từ cuối về đầu thì phần bị dồn là phần đã xét rồi. Trong code thật, `nums.removeIf(n -> n < 0)` gọn và nhanh hơn.

```java
for (int i = nums.size() - 1; i >= 0; i--) {
```
</details>

### 3. Tự viết

Tính giá vé xem phim bằng **switch expression**. Giá gốc: thứ bảy và chủ nhật 120.000, các ngày khác 90.000. Trẻ dưới 13 tuổi và người từ 60 tuổi được giảm một nửa.

```java title="TicketPrice.java"
public class TicketPrice {
    enum Day { MON, TUE, WED, THU, FRI, SAT, SUN }

    static int price(Day day, int age) {
        return 0;    // TODO
    }

    public static void main(String[] args) {
        check("người lớn, ngày thường", 90_000, price(Day.MON, 30));
        check("người lớn, cuối tuần", 120_000, price(Day.SUN, 30));
        check("trẻ em, cuối tuần", 60_000, price(Day.SAT, 12));
        check("13 tuổi không được giảm", 90_000, price(Day.FRI, 13));
        check("60 tuổi được giảm", 45_000, price(Day.TUE, 60));
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- `case SAT, SUN -> ...` gom được nhiều giá trị.
- Liệt kê đủ 7 ngày thì không cần `default`.
</details>

<details>
<summary>Lời giải</summary>

Không viết `default` là có chủ đích. Nếu sau này enum có thêm giá trị mới, trình biên dịch sẽ báo lỗi ngay tại đây.

```java
int base = switch (day) {
    case SAT, SUN -> 120_000;
    case MON, TUE, WED, THU, FRI -> 90_000;
};
return age < 13 || age >= 60 ? base / 2 : base;
```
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
