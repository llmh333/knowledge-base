---
title: Toán tử và phép tính số học
sidebar_label: Toán tử
description: Chia số nguyên, tràn số, sai số dấu phẩy động, BigDecimal, ++i và i++, toán tử so sánh và logic.
tags: [java-core]
---

## Câu hỏi tự hỏi

- `5 / 2` bằng bao nhiêu? `-7 % 3` bằng bao nhiêu?
- Tại sao `0.1 + 0.2 != 0.3`? Tính tiền thì dùng kiểu gì?
- `i++` và `++i` khác nhau thế nào?
- `&&` và `&` khác nhau thế nào?

## Phép chia số nguyên và phép chia lấy dư

Khi **cả hai** toán hạng là số nguyên, phép chia cũng là chia số nguyên: phần thập phân bị **cắt bỏ** (làm tròn về phía 0), không làm tròn.

```java title="IntegerMathDemo.java"
public class IntegerMathDemo {
    public static void main(String[] args) {
        System.out.println(5 / 2);      // 2
        System.out.println(-5 / 2);     // -2 (cắt về phía 0, không phải -3)
        System.out.println(5 / 2.0);    // 2.5: chỉ cần một vế là số thực
        System.out.println(-7 % 3);     // -1: dấu của kết quả theo số bị chia
        System.out.println(Math.floorMod(-7, 3)); // 2: luôn không âm khi số chia dương

        // Tràn số: int vượt quá giới hạn sẽ "quay vòng" mà không báo lỗi
        int max = Integer.MAX_VALUE;
        System.out.println(max + 1);    // -2147483648

        try {
            Math.addExact(max, 1);      // ném ArithmeticException khi tràn
        } catch (ArithmeticException e) {
            System.out.println("Tràn số: " + e.getMessage());
        }

        // Bẫy hay gặp: phép nhân bị tràn TRƯỚC khi gán vào long
        long wrong = 24 * 60 * 60 * 1000 * 1000;   // tính bằng int, đã tràn
        long right = 24L * 60 * 60 * 1000 * 1000;  // tính bằng long ngay từ đầu
        System.out.println(wrong + " vs " + right);
    }
}
```

:::caution[Bẫy: chia cho 0]
- Số nguyên chia cho 0: ném `ArithmeticException`.
- Số thực chia cho 0: **không lỗi**, ra `Infinity` hoặc `NaN` (`0.0 / 0`).
:::

## Số thực không chính xác tuyệt đối

`float` và `double` lưu số theo chuẩn IEEE 754 ở **hệ nhị phân**. Nhiều số thập phân đơn giản như `0.1` không biểu diễn chính xác được trong hệ nhị phân, giống như `1/3` không viết chính xác được trong hệ thập phân.

```java title="FloatingPointDemo.java"
import java.math.BigDecimal;
import java.math.RoundingMode;

public class FloatingPointDemo {
    public static void main(String[] args) {
        System.out.println(0.1 + 0.2);          // 0.30000000000000004
        System.out.println(0.1 + 0.2 == 0.3);   // false

        // So sánh số thực: dùng sai số cho phép
        System.out.println(Math.abs((0.1 + 0.2) - 0.3) < 1e-9); // true

        // Tiền tệ: dùng BigDecimal, khởi tạo từ String
        BigDecimal price = new BigDecimal("0.1");
        BigDecimal total = price.add(new BigDecimal("0.2"));
        System.out.println(total);                                  // 0.3
        System.out.println(new BigDecimal(0.1));                    // lộ rõ sai số của double
        System.out.println(new BigDecimal("10").divide(new BigDecimal("3"), 2, RoundingMode.HALF_UP)); // 3.33
    }
}
```

:::tip[Áp dụng thực tế]
Với tiền, dùng `BigDecimal` (khởi tạo bằng `String` hoặc `BigDecimal.valueOf(double)`, đừng dùng `new BigDecimal(double)`), hoặc lưu số nguyên theo đơn vị nhỏ nhất (ví dụ lưu đồng hoặc cent dưới dạng `long`). Trong database thì dùng kiểu `DECIMAL`/`NUMERIC`.
:::

## `i++` và `++i`

Cả hai đều tăng `i` thêm 1. Khác nhau ở **giá trị của biểu thức**:

- `i++` (hậu tố): trả về giá trị **cũ**, rồi mới tăng.
- `++i` (tiền tố): tăng trước, trả về giá trị **mới**.

```java
int i = 5;
int a = i++;   // a = 5, i = 6
int b = ++i;   // i = 7, b = 7
i = i++;       // i vẫn là 7! Giá trị cũ (7) được gán đè lại sau khi tăng
```

`i++` cũng **không phải thao tác nguyên tử** (atomic): nó gồm 3 bước đọc, cộng, ghi. Trong môi trường đa luồng, hai thread cùng `count++` có thể làm mất bớt lần tăng. Xem thêm ở phần Concurrency.

## Toán tử so sánh và logic

| Toán tử | Ý nghĩa | Ghi chú |
|---|---|---|
| `==` | Với primitive: so sánh giá trị. Với object: so sánh **địa chỉ** | Muốn so sánh nội dung object thì dùng `equals()` |
| `&&`, `\|\|` | AND, OR **ngắn mạch** | Vế phải không được tính nếu vế trái đã quyết định kết quả |
| `&`, `\|` | AND, OR **không ngắn mạch** (với boolean), hoặc phép toán bit (với số) | Luôn tính cả hai vế |
| `^` | XOR | |
| `>>`, `>>>` | Dịch phải có dấu, dịch phải không dấu | |

Ngắn mạch rất hay được dùng để tránh `NullPointerException`:

```java
if (user != null && user.isActive()) { ... }  // an toàn
if (user != null & user.isActive()) { ... }   // vẫn gọi isActive() khi user là null
```

### Toán tử gán kết hợp tự ép kiểu

```java
short s = 10;
s = s + 1;   // LỖI biên dịch: s + 1 là int
s += 1;      // OK: += tự ép kiểu về short
```

## Thứ tự ưu tiên

Nhân, chia, chia lấy dư được tính trước cộng, trừ. Các toán tử cùng mức tính từ trái sang phải. Khi biểu thức phức tạp, **dùng dấu ngoặc** cho rõ ràng thay vì bắt người đọc nhớ bảng thứ tự ưu tiên.

```java
System.out.println("Tổng: " + 1 + 2);   // "Tổng: 12": nối chuỗi từ trái sang phải
System.out.println("Tổng: " + (1 + 2)); // "Tổng: 3"
System.out.println(1 + 2 + " là tổng"); // "3 là tổng"
```

## Tự kiểm tra

<details>
<summary>Kết quả của int x = 10; x = x++ + ++x; là bao nhiêu?</summary>

`x++` trả về 10 (x thành 11), `++x` tăng x lên 12 và trả về 12. Tổng 10 + 12 = 22, gán vào x. Kết quả `x = 22`. Code thực tế đừng bao giờ viết như vậy.
</details>

<details>
<summary>Math.round(-2.5) và Math.round(2.5) cho kết quả gì?</summary>

`Math.round` làm tròn bằng cách cộng 0,5 rồi lấy phần nguyên nhỏ hơn hoặc bằng (floor). `Math.round(2.5)` = 3, `Math.round(-2.5)` = floor(-2.0) = -2.
</details>

<details>
<summary>Tại sao new BigDecimal(0.1) lại không bằng new BigDecimal("0.1")?</summary>

`0.1` dạng `double` vốn đã không chính xác (thực tế là 0.1000000000000000055511...). `new BigDecimal(double)` giữ nguyên sai số đó. Khởi tạo từ `String` thì có đúng giá trị 0.1.
</details>

## Thực hành

### 1. Đoán kết quả



```java title="OperatorPredict.java"
public class OperatorPredict {
    static boolean yes(String name) {
        System.out.print(name + " ");
        return true;
    }

    public static void main(String[] args) {
        System.out.println(1 + 2 + "3" + 4 + 5);              // (1)
        System.out.println(7 / 2 * 2.0);                      // (2)
        System.out.println(-7 / 2 + " " + -7 % 2);            // (3)
        System.out.println(yes("A") || yes("B") && yes("C")); // (4)
        System.out.println(yes("A") | yes("B"));              // (5)
        int i = 5;
        int j = i++ * 2 + i;
        System.out.println(i + " " + j);                      // (6)
        System.out.println(1.0 / 0);                          // (7)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
3345
6.0
-3 -1
A true
A B true
6 16
Infinity
```

- (1) Tính từ trái sang: `1 + 2 = 3`, gặp chuỗi thì thành nối chuỗi: `"33"`, `"334"`, `"3345"`.
- (2) `7 / 2` là phép chia số nguyên, ra 3, rồi mới nhân 2.0.
- (3) Phép chia cắt về phía 0, và số dư mang dấu của số bị chia.
- (4) `&&` ưu tiên hơn `||`, nhưng vế trái đã là `true` nên cả cụm bên phải không được gọi.
- (5) `|` không ngắn mạch, nên cả hai vế đều chạy.
- (6) `i++` trả về 5 rồi tăng `i` lên 6: `5 * 2 + 6 = 16`.
- (7) Chia số thực cho 0 không ném lỗi.
</details>

### 2. Sửa lỗi

Thanh tiến độ luôn hiện 0% cho tới khi xong hẳn. Tìm nguyên nhân và sửa.

```java title="Progress.java"
public class Progress {
    static int percent(int done, int total) {
        return done / total * 100;
    }

    public static void main(String[] args) {
        System.out.println(percent(1, 4) + "%  (mong đợi 25%)");
        System.out.println(percent(99, 100) + "%  (mong đợi 99%)");
        System.out.println(percent(30_000_000, 40_000_000) + "%  (mong đợi 75%)");
    }
}
```

<details>
<summary>Lời giải</summary>

`done / total` là phép chia số nguyên, ra 0 khi `done < total`. Phải nhân trước, chia sau.

Chỉ đổi thành `done * 100 / total` thì dòng thứ ba vẫn sai, vì `30_000_000 * 100` tràn `int`. Viết `100L` để phép nhân chạy bằng `long`.

```java
return (int) (done * 100L / total);
```
</details>

### 3. Tự viết

Đổi số giây thành dạng `hh:mm:ss`, mỗi phần ít nhất 2 chữ số.

```java title="TimeFormat.java"
public class TimeFormat {
    static String format(int seconds) {
        return "";    // TODO
    }

    public static void main(String[] args) {
        check("0 giây", "00:00:00", format(0));
        check("59 giây", "00:00:59", format(59));
        check("1 phút", "00:01:00", format(60));
        check("1 giờ 1 phút 1 giây", "01:01:01", format(3661));
        check("cuối ngày", "23:59:59", format(86_399));
        check("hơn 100 giờ", "100:00:00", format(360_000));
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- Dùng `/` để lấy phần nguyên, `%` để lấy phần còn lại.
- `String.format("%02d", n)` thêm số 0 ở đầu khi thiếu chữ số.
</details>

<details>
<summary>Lời giải</summary>

`%` và `/` cùng độ ưu tiên và tính từ trái sang, nên `seconds % 3600 / 60` là `(seconds % 3600) / 60`.

```java
int h = seconds / 3600;
int m = seconds % 3600 / 60;
int s = seconds % 60;
return String.format("%02d:%02d:%02d", h, m, s);
```
</details>

## Tóm tắt 30 giây

> Chia hai số nguyên cho kết quả nguyên, cắt về phía 0. Số nguyên tràn thì quay vòng mà không báo lỗi, trừ khi dùng `Math.addExact`. `double` không biểu diễn chính xác các số như 0.1, nên tiền tệ phải dùng `BigDecimal` khởi tạo từ `String`. `i++` trả giá trị cũ, `++i` trả giá trị mới, và cả hai đều không atomic. `&&` và `||` ngắn mạch, nên thường dùng để kiểm tra null.

## Nguồn tham khảo

- [Jenkov: Java Math Operators and Math Class](https://jenkov.com/tutorials/java/math-operators-and-math-class.html)
- [Jenkov: Java Operations](https://jenkov.com/tutorials/java/operations.html)
