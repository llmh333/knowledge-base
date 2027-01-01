---
title: Functional interface
description: Định nghĩa functional interface, @FunctionalInterface, các interface có sẵn trong java.util.function, bản dành cho kiểu nguyên thủy, tự viết functional interface.
tags: [functional]
---

## Câu hỏi tự hỏi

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

## Thực hành

### 1. Đoán kết quả

Chú ý dòng nào **chạy** hàm, dòng nào chỉ **tạo** hàm.

```java title="WhenRunPredict.java"
import java.util.function.BinaryOperator;
import java.util.function.Consumer;
import java.util.function.Function;
import java.util.function.Predicate;
import java.util.function.Supplier;

public class WhenRunPredict {
    static int load() {
        System.out.println("load");
        return 7;
    }

    public static void main(String[] args) {
        Supplier<Integer> s = WhenRunPredict::load;
        System.out.println("đã tạo supplier");                  // (1)
        System.out.println(s.get() + s.get());                  // (2)
        Consumer<String> c = x -> System.out.print(x + " ");
        c.andThen(x -> System.out.println(x.length())).accept("Java"); // (3)
        Predicate<String> empty = String::isEmpty;
        System.out.println(empty.negate().test(""));            // (4)
        Function<Integer, Function<Integer, Integer>> add = a -> b -> a + b;
        System.out.println(add.apply(3).apply(4));              // (5)
        BinaryOperator<String> longer = BinaryOperator.maxBy((a, b) -> a.length() - b.length());
        System.out.println(longer.apply("táo", "xoài"));        // (6)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
đã tạo supplier
load
load
14
Java 4
false
7
xoài
```

- (1) `WhenRunPredict::load` chỉ tạo object, `load` chưa chạy. (2) Mỗi `get()` chạy lại một lần.
- (3) `andThen` ghép hai `Consumer`, cả hai nhận cùng một tham số.
- (5) Hàm trả về hàm: `add.apply(3)` là "hàm cộng thêm 3".
</details>

### 2. Sửa lỗi

Một số khách chưa có điểm làm chương trình lỗi. Sửa bằng cách chọn đúng functional interface, khách chưa có điểm tính là 0.

```java title="UnboxBug.java"
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;

public class UnboxBug {
    static int sum(List<String> users, Function<String, Integer> points) {
        int total = 0;
        for (String u : users) total += points.apply(u);
        return total;
    }

    public static void main(String[] args) {
        Map<String, Integer> points = new HashMap<>(Map.of("an", 5, "chi", 7));
        System.out.println(sum(List.of("an", "binh", "chi"), points::get));
    }
}
```

<details>
<summary>Lời giải</summary>

`Function<String, Integer>` cho phép trả về `null`, và `sum` unboxing giá trị đó. `ToIntFunction` trả về `int` nên nói rõ "luôn phải có số", đồng thời không boxing từng phần tử. Việc xử lý khách chưa có điểm chuyển về bên gọi, nơi biết ý nghĩa của nó.

Lưu ý: truyền `points::get` vào `ToIntFunction` vẫn biên dịch được và vẫn lỗi khi chạy, nên phải đổi cả hai chỗ.

```java
import java.util.function.ToIntFunction;

static int sum(List<String> users, ToIntFunction<String> points) {
    int total = 0;
    for (String u : users) total += points.applyAsInt(u);
    return total;
}

System.out.println(sum(List.of("an", "binh", "chi"), u -> points.getOrDefault(u, 0)));
```
</details>

### 3. Tự viết

Viết functional interface `Rule<T>`: kiểm tra một giá trị, trả về thông báo lỗi hoặc `null` nếu hợp lệ. Thêm `and` (dừng ở lỗi đầu tiên) và `of` (tạo từ `Predicate`).

```java title="RuleDemo.java"
import java.util.function.Predicate;

public class RuleDemo {
    @FunctionalInterface
    interface Rule<T> {
        String check(T value);

        static <T> Rule<T> of(Predicate<T> ok, String message) { return v -> null; }   // TODO
        default Rule<T> and(Rule<T> next) { return this; }                             // TODO
    }

    public static void main(String[] args) {
        Rule<String> notBlank = Rule.of(s -> s != null && !s.isBlank(), "bắt buộc");
        Rule<String> maxTen = Rule.of(s -> s.length() <= 10, "tối đa 10 ký tự");
        Rule<String> username = notBlank.and(maxTen).and(s -> s.equals("admin") ? "tên đã có người dùng" : null);

        check("hợp lệ", null, username.check("an"));
        check("lỗi thứ nhất", "bắt buộc", username.check("  "));
        check("null dừng ở quy tắc đầu, không bị NPE", "bắt buộc", username.check(null));
        check("lỗi thứ hai", "tối đa 10 ký tự", username.check("nguyenvanan"));
        check("quy tắc viết thẳng bằng lambda", "tên đã có người dùng", username.check("admin"));
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- `and` trả về một `Rule` mới: chạy quy tắc hiện tại trước, chỉ chạy `next` khi chưa có lỗi.
</details>

<details>
<summary>Lời giải</summary>

Interface vẫn là functional interface dù có thêm method `default` và `static`, vì chỉ có **một** method trừu tượng. Tự viết interface riêng hợp lý khi tên gọi có ý nghĩa nghiệp vụ. Nếu không, dùng các interface có sẵn.

```java
static <T> Rule<T> of(Predicate<T> ok, String message) {
    return v -> ok.test(v) ? null : message;
}
default Rule<T> and(Rule<T> next) {
    return v -> {
        String error = check(v);
        return error != null ? error : next.check(v);
    };
}
```
</details>

## Tóm tắt 30 giây

> Functional interface có đúng một method trừu tượng. Default method, static method và method trùng với method của `Object` không tính, nên `Comparator` vẫn là functional interface. `@FunctionalInterface` không bắt buộc, chỉ giúp trình biên dịch kiểm tra. Sáu interface cốt lõi: `Function`, `Predicate`, `Consumer`, `Supplier`, `UnaryOperator`, `BinaryOperator`, cộng các bản hai tham số `Bi...` và bản cho kiểu nguyên thủy để tránh boxing.

## Nguồn tham khảo

- [Jenkov: Java Functional Interfaces](https://jenkov.com/tutorials/java-functional-programming/functional-interfaces.html)
