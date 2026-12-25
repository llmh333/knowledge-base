---
title: Enum
description: Enum là class đặc biệt, field và method trong enum, abstract method, enum singleton, EnumSet và EnumMap, ordinal.
tags: [java-core, interview]
---

## Câu hỏi phỏng vấn thường gặp

- Enum trong Java khác hằng số `int` thế nào?
- Enum có constructor, field, method được không?
- Tại sao enum là cách tốt nhất để làm Singleton?
- Có nên lưu `ordinal()` của enum xuống database không?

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

## Bẫy thường gặp

:::caution[Bẫy phỏng vấn]
- **Đừng lưu `ordinal()` xuống database.** Chỉ cần ai đó chèn thêm một giá trị vào giữa danh sách enum là toàn bộ dữ liệu cũ bị hiểu sai. Lưu `name()`. Với JPA, dùng `@Enumerated(EnumType.STRING)` thay vì mặc định `ORDINAL`.
- **`valueOf` phân biệt hoa thường** và ném `IllegalArgumentException` nếu không khớp. Đừng truyền thẳng dữ liệu người dùng nhập vào mà không xử lý lỗi.
- **Đổi tên một hằng enum** cũng là thay đổi gây vỡ (breaking change) nếu tên đó đã được lưu trong database hoặc gửi qua API.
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

> Enum là class `final` kế thừa `java.lang.Enum`, mỗi hằng là một object duy nhất, nên an toàn kiểu và so sánh được bằng `==`. Enum có field, constructor private, method, và mỗi hằng có thể cài đặt method riêng. Enum là cách làm Singleton an toàn nhất. `EnumSet` và `EnumMap` là lựa chọn tối ưu cho enum. Lưu enum xuống database bằng tên, không bằng `ordinal`.

## Nguồn tham khảo

- [Jenkov: Java Enums](https://jenkov.com/tutorials/java/enums.html)
