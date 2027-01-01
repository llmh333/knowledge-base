---
title: Enum
description: Enum là class đặc biệt, field và method trong enum, abstract method, enum singleton, EnumSet và EnumMap, cách lưu enum xuống database.
tags: [java-core]
---

## Câu hỏi tự hỏi

- Enum trong Java khác hằng số `int` thế nào?
- Enum có constructor, field, method được không?
- Tại sao enum là cách tốt nhất để làm Singleton?
- Lưu enum xuống database bằng `ordinal()`, `name()` hay mã riêng, mỗi cách hợp khi nào?

## Bản chất: enum là class đặc biệt

```java
public enum OrderStatus { PENDING, PAID, SHIPPED, CANCELLED }
```

Trình biên dịch biến đoạn trên thành một class `final` kế thừa `java.lang.Enum`, với mỗi giá trị là một hằng `public static final` chứa **object duy nhất** của class đó. Vì vậy:

- **An toàn kiểu**: method nhận `OrderStatus` thì không thể truyền vào số `7` hay chuỗi `"PAYED"` viết sai chính tả.
- **So sánh bằng `==` được**, vì mỗi giá trị chỉ có đúng một object.
- Có sẵn `values()`, `valueOf(String)`, `name()`, `ordinal()`, và cài đặt sẵn `Comparable`, `Serializable`.

## Enum có field, constructor, method

```java title="EnumDemo.java"
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.Map;

public class EnumDemo {
    enum OrderStatus {
        PENDING("Chờ thanh toán"),
        PAID("Đã thanh toán"),
        SHIPPED("Đang giao"),
        CANCELLED("Đã hủy");

        private final String label;                     // field
        OrderStatus(String label) { this.label = label; } // constructor luôn là private
        String label() { return label; }
        boolean isFinal() { return this == CANCELLED; }
    }

    // Mỗi hằng tự cài đặt abstract method: thay cho một loạt if/switch
    enum Operation {
        PLUS  { int apply(int a, int b) { return a + b; } },
        MINUS { int apply(int a, int b) { return a - b; } };
        abstract int apply(int a, int b);
    }

    public static void main(String[] args) {
        OrderStatus s = OrderStatus.valueOf("PAID");
        System.out.println(s + " - " + s.label() + " - ordinal " + s.ordinal());

        for (OrderStatus st : OrderStatus.values()) {
            System.out.print(st.name() + " ");
        }
        System.out.println();

        System.out.println(Operation.PLUS.apply(3, 2));   // 5

        EnumSet<OrderStatus> active = EnumSet.of(OrderStatus.PENDING, OrderStatus.PAID);
        System.out.println(active.contains(s));           // true

        Map<OrderStatus, Integer> counter = new EnumMap<>(OrderStatus.class);
        counter.merge(OrderStatus.PAID, 1, Integer::sum);
        System.out.println(counter);                      // {PAID=1}

        try {
            OrderStatus.valueOf("PAYED");
        } catch (IllegalArgumentException e) {
            System.out.println("Sai tên: " + e.getMessage());
        }
    }
}
```

**`EnumSet` và `EnumMap`** được tối ưu riêng cho enum: bên trong dùng dãy bit (`EnumSet`) hoặc mảng đánh chỉ số theo `ordinal` (`EnumMap`), nên nhanh và ít tốn bộ nhớ hơn hẳn `HashSet` và `HashMap`.

## Enum Singleton

```java
public enum AppConfig {
    INSTANCE;
    private final Map<String, String> values = new HashMap<>();
    public String get(String key) { return values.get(key); }
}
// Dùng: AppConfig.INSTANCE.get("db.url")
```

Đây là cách làm Singleton mà Joshua Bloch khuyên dùng trong *Effective Java*, vì JVM đảm bảo:
- **Thread-safe**: hằng enum được khởi tạo khi nạp class, và JVM đảm bảo việc này an toàn.
- **Chống tạo thêm object bằng reflection**: gọi constructor của enum qua reflection sẽ bị ném exception.
- **Chống tạo thêm object khi deserialize**: enum được serialize theo tên và luôn trả về đúng hằng có sẵn.

## Lưu enum xuống database

Có ba cách lưu, mỗi cách đánh đổi khác nhau:

| Cách lưu | Ưu điểm | Nhược điểm | Hợp khi |
|---|---|---|---|
| `ordinal()` | Nhỏ gọn (1 số nhỏ) | Đổi thứ tự khai báo là sai dữ liệu, không có lỗi báo | Enum cố định hẳn, có quy ước chỉ thêm vào cuối |
| `name()` | Dễ đọc trực tiếp trong DB, không phụ thuộc thứ tự | Đổi tên hằng là hỏng dữ liệu cũ, tốn chỗ hơn số | Hệ thống nhỏ, cần đọc DB bằng mắt, enum ít đổi tên |
| **Mã riêng** (`code`) | Không phụ thuộc thứ tự lẫn tên, gọn như số | Phải viết thêm field và method tra cứu | Dữ liệu sống lâu, nhiều hệ thống dùng chung DB |

Cách thứ ba là lựa chọn an toàn nhất cho hệ thống lớn: gắn cho mỗi hằng một mã cố định và chỉ lưu mã đó.

```java title="EnumStorageDemo.java"
import java.util.Arrays;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

public class EnumStorageDemo {
    enum V1 { PENDING, PAID, SHIPPED }                      // DB đã lưu ordinal 0, 1, 2
    enum V2 { PENDING, CONFIRMED, PAID, SHIPPED }           // ai đó chèn CONFIRMED vào giữa

    enum OrderStatus {
        PENDING(10), CONFIRMED(15), PAID(20), SHIPPED(30);

        private final int code;                              // mã lưu DB, đã lưu thì không đổi
        OrderStatus(int code) { this.code = code; }
        public int code() { return code; }

        private static final Map<Integer, OrderStatus> BY_CODE =
            Arrays.stream(values()).collect(Collectors.toMap(OrderStatus::code, Function.identity()));

        public static OrderStatus fromCode(int code) {
            OrderStatus s = BY_CODE.get(code);
            if (s == null) throw new IllegalArgumentException("Mã không hợp lệ: " + code);
            return s;
        }
    }

    public static void main(String[] args) {
        int saved = V1.PAID.ordinal();
        System.out.println("DB đang lưu: " + saved);                       // 1
        System.out.println("Đọc lại bằng V2: " + V2.values()[saved]);      // CONFIRMED (sai)

        int code = OrderStatus.PAID.code();
        System.out.println(code + " -> " + OrderStatus.fromCode(code));    // 20 -> PAID
        OrderStatus.fromCode(99);                                          // ném IllegalArgumentException
    }
}
```

Khi chạy, `PAID` được lưu bằng ordinal `1` nhưng đọc lại thành `CONFIRMED` sau khi chèn một hằng vào giữa, mà không có lỗi nào. Với mã riêng, `PAID` luôn là `20` dù bạn sắp xếp lại hay chèn thêm hằng.

Một vài lưu ý khi dùng mã riêng:
- **Đặt mã cách quãng** (10, 20, 30) để còn chỗ chèn giá trị mới ở giữa mà không phải đánh lại số.
- **Mã đã lưu thì không đổi và không dùng lại**, kể cả khi hằng đó bị bỏ.
- **Tra cứu bằng `Map`** dựng một lần khi nạp class, không cần lặp qua `values()` mỗi lần đọc.
- **Với JPA**, đặt logic chuyển đổi trong một `AttributeConverter<OrderStatus, Integer>` (gọi `code()` khi ghi, `fromCode()` khi đọc) rồi gắn `@Convert`. Lưu ý kiểu mặc định của `@Enumerated` là `ORDINAL`, nên nếu dùng `@Enumerated` thì phải chỉ định rõ `EnumType.STRING` hoặc `EnumType.ORDINAL` để ý định không bị ẩn.
- Nếu vẫn dùng `ordinal()`, ghi chú ngay trên enum, ví dụ `// Lưu DB theo ordinal: chỉ thêm vào cuối, không chèn giữa, không đổi thứ tự`.

## Bẫy thường gặp

:::caution[Bẫy thường gặp]
- **`ordinal()` phụ thuộc thứ tự khai báo.** Nếu lưu `ordinal()` xuống database, chỉ cần ai đó chèn hoặc đổi thứ tự hằng là toàn bộ dữ liệu cũ bị hiểu sai mà không có lỗi nào báo. Chỉ nên dùng khi enum cố định và có quy ước chỉ thêm vào cuối, còn thông thường nên dùng mã riêng (xem phần trên).
- **`valueOf` phân biệt hoa thường** và ném `IllegalArgumentException` nếu không khớp. Đừng truyền thẳng dữ liệu người dùng nhập vào mà không xử lý lỗi.
- **Đổi tên một hằng enum** cũng là thay đổi gây vỡ (breaking change) nếu tên đó (`name()`) đã được lưu trong database hoặc gửi qua API. Mã riêng tránh được cả hai loại rủi ro này.
:::

## Tự kiểm tra

<details>
<summary>Enum có kế thừa được class khác không? Có cài đặt interface được không?</summary>

Không kế thừa được, vì enum đã ngầm kế thừa `java.lang.Enum` và Java chỉ cho kế thừa một class. Nhưng enum **cài đặt được interface**, kể cả nhiều interface.
</details>

<details>
<summary>Tại sao so sánh enum bằng == lại an toàn hơn equals()?</summary>

Mỗi hằng enum chỉ có một object nên `==` luôn cho kết quả đúng. Ngoài ra `==` không ném `NullPointerException` khi vế trái là `null`, và được kiểm tra kiểu lúc biên dịch: so sánh hai enum khác loại sẽ báo lỗi ngay.
</details>

## Tóm tắt 30 giây

> Enum là class `final` kế thừa `java.lang.Enum`, mỗi hằng là một object duy nhất, nên an toàn kiểu và so sánh được bằng `==`. Enum có field, constructor private, method, và mỗi hằng có thể cài đặt method riêng. Enum là cách làm Singleton an toàn nhất. `EnumSet` và `EnumMap` là lựa chọn tối ưu cho enum. Khi lưu enum xuống database: `ordinal()` gọn nhưng phụ thuộc thứ tự, `name()` dễ đọc nhưng phụ thuộc tên, còn mã riêng không phụ thuộc gì và là lựa chọn an toàn nhất cho dữ liệu sống lâu.

## Nguồn tham khảo

- [Jenkov: Java Enums](https://jenkov.com/tutorials/java/enums.html)
