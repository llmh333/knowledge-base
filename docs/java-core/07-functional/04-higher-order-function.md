---
title: Higher-order function
description: Hàm nhận hàm hoặc trả về hàm, ví dụ trong thư viện chuẩn, tự viết retry, memoize, decorator, và cách Spring dùng higher-order function.
tags: [functional]
---

## Câu hỏi tự hỏi

- Higher-order function là gì? Cho ví dụ trong Java.
- Viết một hàm nhận vào một hàm khác và trả về phiên bản có thêm tính năng (log, cache, retry).

## Bản chất

**Higher-order function** là hàm thỏa ít nhất một trong hai điều kiện:
1. **Nhận một hàm làm tham số**, hoặc
2. **Trả về một hàm** làm kết quả.

Trong Java, "hàm" ở đây là object của một functional interface (thường được tạo bằng lambda).

### Ví dụ có sẵn trong thư viện chuẩn

| Higher-order function | Loại | Ghi chú |
|---|---|---|
| `Collections.sort(list, comparator)` | Nhận hàm | Sắp xếp theo tiêu chí truyền vào |
| `comparator.reversed()` | **Trả về** hàm | Trả về một `Comparator` mới đảo ngược kết quả |
| `stream.map(fn)`, `filter(pred)`, `reduce(op)` | Nhận hàm | |
| `Comparator.comparing(keyExtractor)` | Nhận hàm **và** trả về hàm | |
| `Optional.map`, `orElseGet(supplier)` | Nhận hàm | |
| `CompletableFuture.thenApply(fn)` | Nhận hàm | Phần Concurrency |

## Tự viết higher-order function

Sức mạnh thật sự là bạn có thể **tách phần "khung" lặp lại** (thử lại, cache, log, đo thời gian, mở/đóng transaction) ra khỏi phần nghiệp vụ, rồi áp dụng cho bất kỳ hàm nào.

```java title="HigherOrderDemo.java"
import java.util.HashMap;
import java.util.Map;
import java.util.function.Function;
import java.util.function.IntUnaryOperator;
import java.util.function.Supplier;

public class HigherOrderDemo {

    // 1. NHẬN hàm: thử lại tối đa n lần
    static <T> T retry(int attempts, Supplier<T> action) {
        RuntimeException last = null;
        for (int i = 1; i <= attempts; i++) {
            try {
                return action.get();
            } catch (RuntimeException e) {
                last = e;
                System.out.println("  lần " + i + " thất bại: " + e.getMessage());
            }
        }
        throw last;
    }

    // 2. NHẬN và TRẢ VỀ hàm: thêm cache cho một hàm pure bất kỳ (memoization)
    static <T, R> Function<T, R> memoize(Function<T, R> fn) {
        Map<T, R> cache = new HashMap<>();
        return input -> cache.computeIfAbsent(input, fn);
    }

    // 3. Decorator: bọc thêm log quanh một hàm, không sửa hàm gốc
    static <T, R> Function<T, R> logged(String name, Function<T, R> fn) {
        return input -> {
            R result = fn.apply(input);
            System.out.println("  " + name + "(" + input + ") = " + result);
            return result;
        };
    }

    // 4. TRẢ VỀ hàm: "nhà máy" tạo hàm
    static IntUnaryOperator multiplier(int factor) {
        return x -> x * factor;
    }

    static int callCount = 0;
    static long slowSquare(int n) {
        callCount++;
        return (long) n * n;  // giả sử đây là phép tính tốn kém
    }

    public static void main(String[] args) {
        int[] calls = {0};
        String result = retry(3, () -> {
            if (++calls[0] < 3) throw new IllegalStateException("timeout");
            return "thành công ở lần " + calls[0];
        });
        System.out.println(result);

        Function<Integer, Long> fastSquare = memoize(HigherOrderDemo::slowSquare);
        fastSquare.apply(12);
        fastSquare.apply(12);
        fastSquare.apply(12);
        System.out.println("slowSquare thực sự chạy " + callCount + " lần"); // 1

        Function<String, Integer> length = logged("length", String::length);
        length.apply("Java");

        IntUnaryOperator triple = multiplier(3);
        System.out.println(triple.applyAsInt(5));                         // 15

        IntUnaryOperator times30 = multiplier(3).andThen(multiplier(10)); // ghép hai hàm (xem bài tiếp theo)
        System.out.println(times30.applyAsInt(2));                        // 2 * 3 * 10 = 60
    }
}
```

:::caution[Bẫy: memoize không thread-safe]
`memoize` ở trên dùng `HashMap`, nên chỉ an toàn khi dùng trên một thread. Dùng từ nhiều thread thì đổi sang `ConcurrentHashMap`. Và chỉ memoize **pure function**: cache kết quả của một hàm phụ thuộc thời gian hay database sẽ trả về dữ liệu cũ.
:::

## Higher-order function trong Spring

Bạn đã dùng higher-order function rất nhiều mà có thể không để ý:

```java
// TransactionTemplate: Spring mở transaction, gọi hàm của bạn, rồi commit hoặc rollback
Order order = transactionTemplate.execute(status -> orderRepository.save(newOrder));

// JdbcTemplate: Spring lo connection và exception, bạn chỉ cung cấp hàm map từng dòng
List<User> users = jdbcTemplate.query("SELECT id, name FROM users",
        (rs, rowNum) -> new User(rs.getLong("id"), rs.getString("name")));
```

Đây là mẫu "template" xử lý exception, viết gọn nhờ lambda: phần khung do framework lo, phần riêng do bạn truyền vào dưới dạng hàm.

## Tự kiểm tra

<details>
<summary>Optional.orElse(createDefault()) và Optional.orElseGet(() -&gt; createDefault()) khác nhau thế nào?</summary>

`orElse` nhận một **giá trị**, nên `createDefault()` luôn được gọi, kể cả khi Optional đã có giá trị. `orElseGet` nhận một **hàm** (`Supplier`), chỉ gọi khi Optional rỗng. Nếu `createDefault()` tốn kém hoặc có side effect thì phải dùng `orElseGet`. Đây chính là lợi ích của việc truyền hàm thay cho giá trị: trì hoãn việc tính toán.
</details>

<details>
<summary>Higher-order function liên quan gì tới Strategy pattern?</summary>

Strategy pattern là truyền vào một object chứa thuật toán để thay đổi hành vi. Với higher-order function, "object chứa thuật toán" chỉ là một lambda. Ví dụ `list.sort(comparator)` chính là Strategy pattern, với comparator là chiến lược sắp xếp.
</details>

## Thực hành

### 1. Đoán kết quả

Mỗi hàm truyền vào được gọi bao nhiêu lần?

```java title="CallCountPredict.java"
import java.util.List;
import java.util.Map;
import java.util.HashMap;
import java.util.Optional;

public class CallCountPredict {
    static int calls = 0;
    static String make() { calls++; return "mới"; }
    static int reset() { int c = calls; calls = 0; return c; }

    public static void main(String[] args) {
        Optional.of("có").orElse(make());
        System.out.println(reset());                                  // (1)
        Optional.of("có").orElseGet(CallCountPredict::make);
        System.out.println(reset());                                  // (2)
        Map<String, String> m = new HashMap<>();
        for (String k : List.of("a", "b", "a")) m.computeIfAbsent(k, x -> make());
        System.out.println(reset());                                  // (3)
        for (String k : List.of("a", "b", "a")) m.putIfAbsent(k, make());
        System.out.println(reset());                                  // (4)
        List.of(1, 2, 3).stream().map(x -> make());
        System.out.println(reset());                                  // (5)
        List.of(1, 2, 3).stream().map(x -> make()).forEach(x -> { });
        System.out.println(reset());                                  // (6)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
1
0
2
3
0
3
```

- (1) `orElse(make())` nhận một **giá trị**, nên `make()` chạy trước khi gọi `orElse`. (2) `orElseGet` nhận một **hàm**, chỉ gọi khi cần.
- (3) Chỉ gọi cho key chưa có. (4) `putIfAbsent` nhận giá trị nên `make()` chạy cả 3 lần dù không lần nào được dùng.
- (5) Stream không có thao tác kết thúc nên không có gì chạy. (6) Có `forEach` thì chạy đủ 3 lần.
</details>

### 2. Sửa lỗi

`timed` đo thời gian chạy của một việc, nhưng khi việc đó lỗi thì không có dòng đo nào, và kết quả trả về bị mất. Sửa cả hai.

```java title="TimedBug.java"
import java.util.function.Supplier;

public class TimedBug {
    static <T> T timed(String name, Supplier<T> work) {
        long start = System.nanoTime();
        work.get();
        long ms = (System.nanoTime() - start) / 1_000_000;
        System.out.println("[đo] " + name + (ms >= 0 ? " đã xong" : ""));
        return null;
    }

    public static void main(String[] args) {
        System.out.println("Kết quả: " + timed("tính", () -> 6 * 7) + " (mong đợi 42)");
        try {
            timed("lỗi", () -> { throw new IllegalStateException("hỏng"); });
        } catch (IllegalStateException e) {
            System.out.println("Bắt được: " + e.getMessage());
        }
    }
}
```

<details>
<summary>Lời giải</summary>

Hàm bọc phải **trong suốt**: trả về đúng kết quả và để exception đi qua nguyên vẹn. `try/finally` không có `catch` làm được cả hai, và vẫn đảm bảo dòng đo luôn được ghi.

```java
static <T> T timed(String name, Supplier<T> work) {
    long start = System.nanoTime();
    try {
        return work.get();
    } finally {
        long ms = (System.nanoTime() - start) / 1_000_000;
        System.out.println("[đo] " + name + (ms >= 0 ? " đã xong" : ""));
    }
}
```
</details>

### 3. Tự viết

Viết `once`: bọc một `Supplier` để nó chỉ chạy một lần, các lần sau trả lại kết quả cũ (kể cả khi kết quả là `null`). Viết thêm `repeat`: áp dụng một hàm `n` lần.

```java title="OnceDemo.java"
import java.util.function.Supplier;
import java.util.function.UnaryOperator;

public class OnceDemo {
    static <T> Supplier<T> once(Supplier<T> source) { return source; }             // TODO
    static <T> UnaryOperator<T> repeat(int n, UnaryOperator<T> f) { return f; }    // TODO

    public static void main(String[] args) {
        int[] calls = {0};
        Supplier<String> config = once(() -> { calls[0]++; return "cấu hình"; });
        check("chưa gọi thì chưa chạy", 0, calls[0]);
        check("lần đầu", "cấu hình", config.get());
        check("lần sau", "cấu hình", config.get());
        check("chỉ chạy một lần", 1, calls[0]);

        int[] nullCalls = {0};
        Supplier<String> nothing = once(() -> { nullCalls[0]++; return null; });
        nothing.get();
        nothing.get();
        check("kết quả null cũng chỉ chạy một lần", 1, nullCalls[0]);

        check("nhân đôi 3 lần", 40, repeat(3, (Integer x) -> x * 2).apply(5));
        check("0 lần thì giữ nguyên", 5, repeat(0, (Integer x) -> x * 2).apply(5));
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- `once` cần nhớ trạng thái. Dùng một cờ `done` riêng, không dựa vào `value == null`.
</details>

<details>
<summary>Lời giải</summary>

Vì cờ chỉ bật sau khi chạy xong, nếu `source` ném lỗi thì lần gọi sau được thử lại. Bản này chưa an toàn khi nhiều thread cùng gọi.

```java
static <T> Supplier<T> once(Supplier<T> source) {
    return new Supplier<>() {
        private boolean done = false;
        private T value;
        @Override public T get() {
            if (!done) {
                value = source.get();
                done = true;       // chỉ đánh dấu khi đã chạy thành công
            }
            return value;
        }
    };
}

static <T> UnaryOperator<T> repeat(int n, UnaryOperator<T> f) {
    return x -> {
        T result = x;
        for (int i = 0; i < n; i++) result = f.apply(result);
        return result;
    };
}
```
</details>

## Tóm tắt 30 giây

> Higher-order function là hàm nhận hàm khác làm tham số hoặc trả về một hàm. Ví dụ trong Java: `Collections.sort(list, comparator)`, `comparator.reversed()`, `stream.map`, `Comparator.comparing`. Nhờ nó, ta tách được phần khung lặp lại (retry, cache, log, transaction) khỏi nghiệp vụ, như cách `TransactionTemplate` và `JdbcTemplate` của Spring hoạt động. Truyền hàm thay cho giá trị còn giúp trì hoãn tính toán, như `orElseGet` so với `orElse`.

## Nguồn tham khảo

- [Jenkov: Java Higher Order Functions](https://jenkov.com/tutorials/java-functional-programming/higher-order-functions.html)
