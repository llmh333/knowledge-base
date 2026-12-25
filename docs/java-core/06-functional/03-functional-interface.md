---
title: Functional interface
description: Định nghĩa functional interface, @FunctionalInterface, các interface có sẵn trong java.util.function, bản dành cho kiểu nguyên thủy, tự viết functional interface.
tags: [functional, interview]
---

## Câu hỏi phỏng vấn thường gặp

- Functional interface là gì? `@FunctionalInterface` có bắt buộc không?
- Kể tên các functional interface có sẵn trong Java 8.
- `Comparator` có hai method `compare` và `equals`. Tại sao nó vẫn là functional interface?
- `Supplier` và `Consumer` khác nhau thế nào?

## Định nghĩa

Functional interface là interface có **đúng một method trừu tượng**. Nó được phép có thêm:
- bao nhiêu `default` method và `static` method cũng được;
- các method trùng với method public của `Object` (`equals`, `hashCode`, `toString`), vì mọi class đều đã có sẵn cài đặt của chúng nên không tính là method trừu tượng.

Đó là lý do `Comparator` vẫn là functional interface dù khai báo cả `compare` lẫn `equals`.

```java
@FunctionalInterface          // không bắt buộc, nhưng nên có
public interface PriceRule {
    long apply(long price);                              // method trừu tượng duy nhất
    default PriceRule then(PriceRule next) {             // default method: được phép
        return p -> next.apply(apply(p));
    }
}
```

`@FunctionalInterface` không bắt buộc. Một interface đủ điều kiện vẫn dùng được với lambda. Annotation này chỉ yêu cầu trình biên dịch **báo lỗi** nếu ai đó vô tình thêm method trừu tượng thứ hai, làm hỏng mọi lambda đang dùng interface này.

## Các interface có sẵn trong `java.util.function`

Thuộc lòng 6 interface sau, các interface khác chỉ là biến thể của chúng:

| Interface | Method | Nhận → trả về | Ví dụ dùng |
|---|---|---|---|
| `Function<T, R>` | `R apply(T t)` | T → R | `map` trong Stream |
| `Predicate<T>` | `boolean test(T t)` | T → boolean | `filter` trong Stream |
| `Consumer<T>` | `void accept(T t)` | T → (không có) | `forEach` |
| `Supplier<T>` | `T get()` | (không có) → T | `orElseGet`, factory, khởi tạo lười |
| `UnaryOperator<T>` | `T apply(T t)` | T → T | `replaceAll` của List |
| `BinaryOperator<T>` | `T apply(T a, T b)` | (T, T) → T | `reduce` |

Biến thể hai tham số: `BiFunction<T, U, R>`, `BiPredicate<T, U>`, `BiConsumer<T, U>` (dùng trong `Map.forEach`).

### Biến thể cho kiểu nguyên thủy

Để tránh boxing, có các biến thể như `IntPredicate`, `IntFunction<R>`, `ToIntFunction<T>`, `IntUnaryOperator`, `IntBinaryOperator`, `IntSupplier`... và tương tự cho `Long`, `Double`.

```java
Function<Integer, Integer> boxed = x -> x * 2;   // mỗi lần gọi: unboxing rồi boxing
IntUnaryOperator primitive = x -> x * 2;         // làm việc trực tiếp với int
```

### Các functional interface "cũ"

Trước Java 8 đã có những interface chỉ có một method trừu tượng, và giờ chúng tự động dùng được với lambda: `Runnable`, `Callable<V>`, `Comparator<T>`, `ActionListener`...

## Ví dụ

```java title="FunctionalInterfaceDemo.java"
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.BiConsumer;
import java.util.function.BinaryOperator;
import java.util.function.Consumer;
import java.util.function.Function;
import java.util.function.IntPredicate;
import java.util.function.Predicate;
import java.util.function.Supplier;
import java.util.function.UnaryOperator;

public class FunctionalInterfaceDemo {

    // Tự viết functional interface khi cần: ví dụ hàm được phép ném checked exception
    @FunctionalInterface
    interface ThrowingFunction<T, R> {
        R apply(T t) throws Exception;
    }

    static <T, R> Function<T, R> unchecked(ThrowingFunction<T, R> f) {
        return t -> {
            try {
                return f.apply(t);
            } catch (Exception e) {
                throw new RuntimeException(e);
            }
        };
    }

    public static void main(String[] args) {
        Function<String, Integer> length = String::length;
        Predicate<String> isLong = s -> s.length() > 3;
        Consumer<String> printer = s -> System.out.println("→ " + s);
        Supplier<List<String>> listFactory = ArrayList::new;
        UnaryOperator<String> shout = s -> s.toUpperCase() + "!";
        BinaryOperator<Integer> max = Math::max;
        IntPredicate isEven = n -> n % 2 == 0;
        BiConsumer<String, Integer> showEntry = (k, v) -> System.out.println(k + " = " + v);

        System.out.println(length.apply("Java"));          // 4
        System.out.println(isLong.test("Go"));             // false
        printer.accept("xin chào");
        List<String> list = listFactory.get();
        list.add("a");
        System.out.println(shout.apply("hello"));          // HELLO!
        System.out.println(max.apply(3, 7));               // 7
        System.out.println(isEven.test(10));               // true
        Map.of("tuổi", 25).forEach(showEntry);

        // Dùng hàm ném checked exception trong Stream
        List<Integer> ports = List.of("8080", "9090").stream()
                .map(unchecked(Integer::parseInt))
                .toList();
        System.out.println(ports);
    }
}
```

:::tip[Áp dụng thực tế]
Trước khi tự viết một functional interface mới, kiểm tra xem `java.util.function` đã có chưa. Chỉ tự viết khi cần **tên có ý nghĩa nghiệp vụ** (như `PriceRule`, `Validator`), hoặc cần **ném checked exception**, hoặc cần **nhiều hơn hai tham số**.
:::

## Tự kiểm tra

<details>
<summary>Supplier, Consumer, Function, Predicate: mỗi cái nhận gì, trả về gì?</summary>

`Supplier` không nhận gì, trả về một giá trị. `Consumer` nhận một giá trị, không trả về gì. `Function` nhận một giá trị, trả về một giá trị khác. `Predicate` nhận một giá trị, trả về `boolean`.
</details>

<details>
<summary>Interface A có một method trừu tượng, interface B extends A và thêm một method trừu tượng nữa. B có phải functional interface không?</summary>

Không. B kế thừa method trừu tượng của A, nên tổng cộng có hai method trừu tượng. Nếu B override method của A bằng một default method thì B lại chỉ còn một method trừu tượng, và khi đó là functional interface.
</details>

## Tóm tắt 30 giây

> Functional interface có đúng một method trừu tượng. Default method, static method và method trùng với method của `Object` không tính, nên `Comparator` vẫn là functional interface. `@FunctionalInterface` không bắt buộc, chỉ giúp trình biên dịch kiểm tra. Sáu interface cốt lõi: `Function`, `Predicate`, `Consumer`, `Supplier`, `UnaryOperator`, `BinaryOperator`, cộng các bản hai tham số `Bi...` và bản cho kiểu nguyên thủy để tránh boxing.

## Nguồn tham khảo

- [Jenkov: Java Functional Interfaces](https://jenkov.com/tutorials/java-functional-programming/functional-interfaces.html)
