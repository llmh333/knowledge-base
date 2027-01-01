---
title: Biến và kiểu dữ liệu
description: Kiểu nguyên thủy và kiểu tham chiếu, stack và heap, wrapper class, autoboxing, Integer cache, var.
tags: [java-core]
---

## Câu hỏi tự hỏi

- Java có những kiểu nguyên thủy nào? Khác gì kiểu tham chiếu?
- Autoboxing và unboxing là gì? Có nguy hiểm gì không?
- Tại sao `Integer a = 127, b = 127; a == b` là `true`, còn với `128` lại là `false`?
- `var` có làm Java thành ngôn ngữ kiểu động không?

## Bản chất: hai họ kiểu dữ liệu

Java chia kiểu dữ liệu thành hai họ, và sự khác biệt nằm ở **biến chứa cái gì**:

| | Kiểu nguyên thủy (primitive) | Kiểu tham chiếu (reference) |
|---|---|---|
| Ví dụ | `int`, `double`, `boolean`, `char` | `String`, `Integer`, mảng, mọi object |
| Biến chứa | **Chính giá trị** | **Địa chỉ** trỏ tới object trên heap |
| Giá trị mặc định (khi là field) | `0`, `0.0`, `false`, `'\u0000'` | `null` |
| Có thể là `null` | Không | Có |
| Dùng được trong generics | Không (`List<int>` không hợp lệ) | Có |

```mermaid
flowchart LR
  subgraph Stack["Stack (của mỗi thread)"]
    a["int a = 5<br/>(giá trị 5)"]
    s["String s<br/>(địa chỉ 0x1A)"]
  end
  subgraph Heap["Heap (dùng chung)"]
    o["object String 'hello'<br/>tại 0x1A"]
  end
  s --> o
```

Biến cục bộ nằm trên **stack** của thread. Object luôn nằm trên **heap**. Biến kiểu tham chiếu chỉ giữ "mũi tên" trỏ tới object.

### 8 kiểu nguyên thủy

| Kiểu | Kích thước | Khoảng giá trị | Ghi chú |
|---|---|---|---|
| `byte` | 8 bit | -128 → 127 | |
| `short` | 16 bit | -32.768 → 32.767 | |
| `int` | 32 bit | khoảng ±2,1 tỷ | Kiểu số nguyên mặc định |
| `long` | 64 bit | khoảng ±9,2 × 10^18 | Viết hậu tố `L`: `10_000_000_000L` |
| `float` | 32 bit | khoảng 7 chữ số thập phân | Viết hậu tố `f`: `3.14f` |
| `double` | 64 bit | khoảng 15 chữ số thập phân | Kiểu số thực mặc định |
| `char` | 16 bit | `'\u0000'` → `'\uffff'` | Một đơn vị mã UTF-16 |
| `boolean` | không quy định cụ thể | `true` / `false` | |

## Wrapper class, autoboxing và Integer cache

Mỗi kiểu nguyên thủy có một **wrapper class** tương ứng: `int` có `Integer`, `double` có `Double`, `boolean` có `Boolean`... Wrapper cho phép dùng số ở những chỗ chỉ nhận object, như collections hay generics.

**Autoboxing** là việc trình biên dịch tự chuyển `int` thành `Integer` (gọi `Integer.valueOf`). **Unboxing** là chiều ngược lại (gọi `intValue()`).

```java title="BoxingDemo.java"
import java.util.ArrayList;
import java.util.List;

public class BoxingDemo {
    public static void main(String[] args) {
        List<Integer> list = new ArrayList<>();
        list.add(5);                 // autoboxing: Integer.valueOf(5)
        int first = list.get(0);     // unboxing: list.get(0).intValue()
        System.out.println(first);

        Integer a = 127, b = 127;
        Integer c = 128, d = 128;
        System.out.println(a == b);      // true: cùng một object lấy từ cache
        System.out.println(c == d);      // false: hai object khác nhau
        System.out.println(c.equals(d)); // true: so sánh giá trị

        // Wrapper là immutable: "tăng" một Integer thực chất là tạo object mới
        Integer x = 10;
        Integer before = x;
        x++;
        System.out.println(before + " " + x + " " + (before == x)); // 10 11 false
    }
}
```

Tại sao `127` cho `true` còn `128` cho `false`? Vì `Integer.valueOf` **cache sẵn** các object từ **-128 đến 127**. Trong khoảng này, mọi lần boxing đều trả về cùng một object, nên `==` (so sánh địa chỉ) ra `true`. Ngoài khoảng này, mỗi lần boxing tạo object mới.

:::caution[Bẫy thường gặp]
- **Luôn so sánh wrapper bằng `equals()`**, không dùng `==`. Code dùng `==` có thể "chạy đúng" khi test với số nhỏ rồi sai trên production khi số lớn hơn 127.
- **Unboxing `null` gây `NullPointerException`**:
  ```java
  Integer count = map.get("missing"); // null
  int c = count;                      // NullPointerException
  ```
- **Boxing trong vòng lặp lớn rất tốn**: `Long sum = 0L; for (...) sum += i;` tạo ra hàng triệu object `Long`. Dùng `long` nguyên thủy.
:::

## Ép kiểu (casting)

- **Widening** (mở rộng, tự động): từ kiểu nhỏ sang kiểu lớn, ví dụ `int` sang `long`, `long` sang `double`.
- **Narrowing** (thu hẹp, phải ép tường minh): từ kiểu lớn sang kiểu nhỏ, **có thể mất dữ liệu**.

```java title="CastingDemo.java"
public class CastingDemo {
    public static void main(String[] args) {
        int i = 130;
        byte b = (byte) i;            // tràn: chỉ giữ 8 bit thấp
        System.out.println(b);        // -126

        double d = 9.99;
        int n = (int) d;              // cắt bỏ phần thập phân, KHÔNG làm tròn
        System.out.println(n);        // 9

        long big = 123_456_789_123L;
        float f = big;                // widening nhưng vẫn mất độ chính xác
        System.out.println(f);        // 1.2345679E11: mất các chữ số cuối
    }
}
```

## `var`: suy luận kiểu cho biến cục bộ (Java 10+)

```java
var names = new ArrayList<String>(); // kiểu được suy ra là ArrayList<String>
names = "abc";                       // LỖI biên dịch: kiểu đã cố định
```

`var` chỉ giúp **không phải viết lại tên kiểu**. Kiểu vẫn được xác định **lúc biên dịch** và không đổi được, nên Java vẫn là ngôn ngữ **kiểu tĩnh**. `var` chỉ dùng được cho biến cục bộ có giá trị khởi tạo, không dùng cho field, tham số hay kiểu trả về.

## Tự kiểm tra

<details>
<summary>Field kiểu int và biến cục bộ kiểu int khi chưa gán giá trị khác nhau thế nào?</summary>

Field được JVM gán giá trị mặc định là `0`. Biến cục bộ **không có** giá trị mặc định: đọc nó trước khi gán sẽ bị lỗi biên dịch "variable might not have been initialized".
</details>

<details>
<summary>Tại sao List&lt;int&gt; không hợp lệ?</summary>

Generics chỉ làm việc với kiểu tham chiếu. Sau type erasure, `List<T>` lưu các phần tử dưới dạng `Object`, mà `int` không phải `Object`. Phải dùng `List<Integer>` (kèm autoboxing).
</details>

<details>
<summary>Đoạn code Long total = 0L; for (long i = 0; i &lt; 1_000_000; i++) total += i; có vấn đề gì?</summary>

Mỗi lần `total += i` sẽ unboxing, cộng, rồi boxing lại thành một object `Long` mới, tức là tạo ra khoảng 1 triệu object rác. Đổi `Long total` thành `long total` là hết.
</details>

## Thực hành

### 1. Đoán kết quả

Chú ý kiểu của từng biểu thức.

```java title="CastPredict.java"
public class CastPredict {
    public static void main(String[] args) {
        System.out.println((byte) 200);           // (1)
        System.out.println((int) -3.99);          // (2)
        System.out.println('a' + 1);              // (3)
        System.out.println((char) ('a' + 1));     // (4)
        System.out.println((int) 3e10);           // (5)
        short s = 10;
        s += 5;
        System.out.println(s);                    // (6)
        Long big = 10L;
        System.out.println(big.equals(10));       // (7)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
-56
-3
98
b
2147483647
15
false
```

- (1) `byte` chỉ chứa từ -128 đến 127. 200 bị cắt còn 8 bit thấp: 200 - 256 = -56.
- (2) Ép sang `int` cắt phần thập phân về phía 0, không làm tròn.
- (3) `char` cộng `int` ra `int`. (4) Ép lại thì mới thành ký tự.
- (5) Số thực quá lớn được đưa về `Integer.MAX_VALUE`, khác với số nguyên bị cắt bit ở (1).
- (6) `s += 5` có ép kiểu ngầm. Viết `s = s + 5` thì lỗi biên dịch.
- (7) `10` được boxing thành `Integer`. `Long.equals` trả về `false` với mọi object không phải `Long`.
</details>

### 2. Sửa lỗi

Chương trình tính tổng điểm thưởng bị lỗi khi gặp khách chưa có điểm. Hãy sửa để khách đó tính là 0 điểm.

```java title="BonusPoints.java"
import java.util.HashMap;
import java.util.Map;

public class BonusPoints {
    public static void main(String[] args) {
        Map<String, Integer> points = new HashMap<>();
        points.put("an", 50);
        points.put("binh", null);          // có tài khoản nhưng chưa có điểm

        int total = 0;
        for (String user : new String[]{"an", "binh", "chi"}) {
            int p = points.get(user);
            total += p;
        }
        System.out.println("Tổng điểm: " + total);
    }
}
```

<details>
<summary>Lời giải</summary>

`int p = points.get(user)` unboxing một `Integer` null nên ném `NullPointerException`. Giữ kết quả ở kiểu `Integer` để kiểm tra null trước.

`getOrDefault(user, 0)` chỉ cứu được `chi`. Với `binh`, key có tồn tại và value là `null`, nên method này vẫn trả về `null`.

```java
Integer p = points.get(user);
total += p == null ? 0 : p;
```
</details>

### 3. Tự viết

Ép `(int)` cắt số âm thầm khi tràn. Viết `safeToInt` ném `ArithmeticException` nếu giá trị không vừa `int`, không dùng `Math.toIntExact`.

```java title="SafeCast.java"
public class SafeCast {
    static int safeToInt(long value) {
        return (int) value;    // TODO
    }

    static boolean overflows(long value) {
        try {
            safeToInt(value);
            return false;
        } catch (ArithmeticException e) {
            return true;
        }
    }

    public static void main(String[] args) {
        check("số nhỏ", 42, safeToInt(42L));
        check("đúng biên trên", Integer.MAX_VALUE, safeToInt(2_147_483_647L));
        check("đúng biên dưới", Integer.MIN_VALUE, safeToInt(-2_147_483_648L));
        check("vượt biên trên", true, overflows(2_147_483_648L));
        check("vượt biên dưới", true, overflows(-2_147_483_649L));
        check("3 tỷ", true, overflows(3_000_000_000L));
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- Ép sang `int` rồi so với giá trị ban đầu. Nếu có bit bị cắt, hai số sẽ khác nhau.
</details>

<details>
<summary>Lời giải</summary>

Khi so sánh `int` với `long`, Java nâng `int` lên `long` nên phép so sánh không mất dữ liệu. Thư viện chuẩn có sẵn `Math.toIntExact` làm đúng việc này.

```java
int result = (int) value;
if (result != value) {
    throw new ArithmeticException("Không vừa int: " + value);
}
return result;
```
</details>

## Tóm tắt 30 giây

> Java có 8 kiểu nguyên thủy lưu trực tiếp giá trị, còn lại là kiểu tham chiếu, biến chỉ chứa địa chỉ trỏ tới object trên heap. Mỗi kiểu nguyên thủy có wrapper class, và trình biên dịch tự boxing/unboxing. Phải so sánh wrapper bằng `equals`, vì `Integer` chỉ cache từ -128 đến 127, và unboxing `null` sẽ gây `NullPointerException`.

## Nguồn tham khảo

- [Jenkov: Java Variables](https://jenkov.com/tutorials/java/variables.html)
- [Jenkov: Java Data Types](https://jenkov.com/tutorials/java/data-types.html)
