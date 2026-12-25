---
title: Toán tử và phép tính số học
sidebar_label: Toán tử
description: Chia số nguyên, tràn số, sai số dấu phẩy động, BigDecimal, ++i và i++, toán tử so sánh và logic.
tags: [java-core, interview]
---

## Câu hỏi phỏng vấn thường gặp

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

`i++` cũng **không phải thao tác nguyên tử** (atomic): nó gồm 3 bước đọc, cộng, ghi. Trong môi trường đa luồng, hai thread cùng `count++` có thể làm mất bớt lần tăng. Xem thêm ở giai đoạn Concurrency.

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

## Tóm tắt 30 giây

> Chia hai số nguyên cho kết quả nguyên, cắt về phía 0. Số nguyên tràn thì quay vòng mà không báo lỗi, trừ khi dùng `Math.addExact`. `double` không biểu diễn chính xác các số như 0.1, nên tiền tệ phải dùng `BigDecimal` khởi tạo từ `String`. `i++` trả giá trị cũ, `++i` trả giá trị mới, và cả hai đều không atomic. `&&` và `||` ngắn mạch, nên thường dùng để kiểm tra null.

## Nguồn tham khảo

- [Jenkov: Java Math Operators and Math Class](https://jenkov.com/tutorials/java/math-operators-and-math-class.html)
- [Jenkov: Java Operations](https://jenkov.com/tutorials/java/operations.html)
