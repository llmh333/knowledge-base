---
title: "CompletableFuture"
description: Hạn chế của Future, tạo CompletableFuture với supplyAsync, nối các bước thenApply, thenCompose, thenCombine, allOf, xử lý lỗi với exceptionally và handle, timeout, chọn executor.
tags: [concurrency]
---

## Câu hỏi tự hỏi

- `CompletableFuture` khác `Future` thế nào?
- `thenApply` và `thenCompose` khác nhau thế nào?
- Gọi song song 3 API rồi gộp kết quả bằng `CompletableFuture` như thế nào?
- `supplyAsync` không truyền executor thì chạy trên thread nào? Có vấn đề gì?

## Hạn chế của Future

`Future` chỉ có `get()` để lấy kết quả, và `get()` **chặn** thread gọi. Không có cách nào nói "khi có kết quả thì làm tiếp việc này", không ghép được hai `Future`, không xử lý lỗi theo kiểu nối chuỗi.

**`CompletableFuture`** (Java 8) giải quyết bằng cách cho phép **nối các bước xử lý bất đồng bộ** (giống như Stream, nhưng cho các giá trị sẽ có trong tương lai), và cũng có thể được hoàn thành thủ công bằng `complete(value)`.

## Tạo và nối các bước

| Method | Giống với | Dùng khi |
|---|---|---|
| `supplyAsync(supplier, executor)` | | Bắt đầu một việc có kết quả |
| `runAsync(runnable, executor)` | | Bắt đầu một việc không có kết quả |
| `thenApply(fn)` | `map` | Biến đổi kết quả: `T → U` |
| `thenCompose(fn)` | `flatMap` | Bước tiếp theo **cũng bất đồng bộ**: `T → CompletableFuture<U>` |
| `thenCombine(other, fn)` | | Gộp kết quả của **hai** future chạy song song |
| `thenAccept(consumer)` | `forEach` | Dùng kết quả, không trả về gì |
| `allOf(f1, f2, ...)` | | Chờ **tất cả** xong |
| `anyOf(f1, f2, ...)` | | Lấy kết quả của future xong **đầu tiên** |

**`thenApply` và `thenCompose`**: nếu hàm của bạn trả về `CompletableFuture<U>` mà dùng `thenApply`, bạn sẽ nhận được `CompletableFuture<CompletableFuture<U>>` lồng nhau. `thenCompose` "làm phẳng" nó thành `CompletableFuture<U>`, giống `map` và `flatMap` của Stream.

Các method có hậu tố `Async` (`thenApplyAsync`) chạy bước đó trên executor (hoặc common pool), còn bản không có `Async` chạy trên thread vừa hoàn thành bước trước.

## Xử lý lỗi

| Method | Khi nào chạy | Làm gì |
|---|---|---|
| `exceptionally(fn)` | Chỉ khi **có lỗi** | Trả về giá trị thay thế (giống `catch`) |
| `handle((result, ex) -> ...)` | **Luôn** chạy | Nhận cả kết quả lẫn lỗi, trả về giá trị mới |
| `whenComplete((result, ex) -> ...)` | **Luôn** chạy | Chỉ quan sát (ví dụ ghi log), không đổi kết quả |

Lỗi xảy ra ở một bước sẽ **bỏ qua** các bước `thenApply` phía sau và đi thẳng tới bước xử lý lỗi gần nhất, giống exception trong code thường.

```java title="CompletableFutureDemo.java"
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

public class CompletableFutureDemo {
    record User(long id, String name) {}
    record Order(String code, long amount) {}

    static void sleep(long ms) {
        try { Thread.sleep(ms); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }

    // Giả lập các lời gọi API mất khoảng 300 ms
    static User fetchUser(long id) { sleep(300); return new User(id, "An"); }
    static List<Order> fetchOrders(long userId) { sleep(300); return List.of(new Order("DH1", 500), new Order("DH2", 700)); }
    static long fetchPoints(long userId) { sleep(300); return 120; }

    public static void main(String[] args) {
        ExecutorService io = Executors.newFixedThreadPool(4);   // executor riêng cho việc chờ IO
        long start = System.currentTimeMillis();

        // Ba lời gọi chạy SONG SONG: tổng thời gian khoảng 300 ms thay vì 900 ms
        CompletableFuture<User> userF = CompletableFuture.supplyAsync(() -> fetchUser(1), io);
        CompletableFuture<List<Order>> ordersF = CompletableFuture.supplyAsync(() -> fetchOrders(1), io);
        CompletableFuture<Long> pointsF = CompletableFuture.supplyAsync(() -> fetchPoints(1), io);

        String summary = CompletableFuture.allOf(userF, ordersF, pointsF)
                .thenApply(v -> {                       // lúc này cả ba đã xong, join() không phải chờ
                    long total = ordersF.join().stream().mapToLong(Order::amount).sum();
                    return userF.join().name() + ": " + ordersF.join().size() + " đơn, tổng " + total
                            + ", " + pointsF.join() + " điểm";
                })
                .join();
        System.out.println(summary + " (" + (System.currentTimeMillis() - start) / 100 * 100 + " ms)");

        // thenCompose: bước sau phụ thuộc kết quả bước trước
        CompletableFuture<Integer> orderCount = CompletableFuture.supplyAsync(() -> fetchUser(2), io)
                .thenCompose(u -> CompletableFuture.supplyAsync(() -> fetchOrders(u.id()), io))
                .thenApply(List::size);
        System.out.println("số đơn: " + orderCount.join());

        // thenCombine: gộp hai kết quả độc lập
        CompletableFuture<String> combined = userF.thenCombine(pointsF, (u, p) -> u.name() + " có " + p + " điểm");
        System.out.println(combined.join());

        // Xử lý lỗi: bước thenApply bị bỏ qua, exceptionally trả giá trị thay thế
        String result = CompletableFuture.supplyAsync(() -> {
                    if (true) throw new IllegalStateException("dịch vụ khuyến mãi lỗi");
                    return "mã giảm giá";
                }, io)
                .thenApply(String::toUpperCase)
                .exceptionally(ex -> "không có khuyến mãi (" + ex.getCause().getMessage() + ")")
                .join();
        System.out.println(result);

        // Timeout (Java 9+): quá hạn thì dùng giá trị mặc định
        String slow = CompletableFuture.supplyAsync(() -> { sleep(2000); return "kết quả chậm"; }, io)
                .completeOnTimeout("giá trị mặc định", 200, TimeUnit.MILLISECONDS)
                .join();
        System.out.println(slow);

        io.shutdownNow();
    }
}
```

## join() và get()

Cả hai đều chặn để chờ kết quả. `get()` ném checked exception (`InterruptedException`, `ExecutionException`), còn `join()` ném unchecked `CompletionException`, nên tiện dùng trong lambda. Chỉ gọi chúng ở **cuối** chuỗi, hoặc khi chắc chắn future đã xong (như sau `allOf`).

:::caution[Bẫy thường gặp: executor mặc định]
`supplyAsync(supplier)` **không truyền executor** sẽ chạy trên `ForkJoinPool.commonPool()`. Pool này dùng chung cho cả JVM (kể cả parallel stream), và chỉ có khoảng **số nhân CPU trừ 1** thread. Nếu các task trong đó chờ IO (gọi API, database), vài request đồng thời là đủ chiếm hết pool, và mọi thứ khác dùng common pool cũng bị chậm theo.

Với việc chờ IO, **luôn truyền executor riêng** (hoặc dùng virtual thread executor trong Java 21).
:::

Một số lưu ý khác:
- `cancel(true)` trên `CompletableFuture` **không interrupt** thread đang chạy task. Nó chỉ đánh dấu future là đã hủy.
- Exception trong các bước sau thường được bọc trong `CompletionException`. Dùng `ex.getCause()` để lấy exception gốc.
- Quên xử lý lỗi và không ai gọi `join()` thì exception biến mất không dấu vết, giống bẫy của `submit`.

## Tự kiểm tra

<details>
<summary>Hàm findUser(id) trả về CompletableFuture&lt;User&gt;. Viết future.thenApply(o -&gt; findUser(o.userId())) thì kiểu của kết quả là gì?</summary>

`CompletableFuture<CompletableFuture<User>>`, tức future lồng future. Dùng `thenCompose` để nhận `CompletableFuture<User>`.
</details>

<details>
<summary>exceptionally và handle khác nhau thế nào?</summary>

`exceptionally` chỉ chạy khi có lỗi, nhận exception và trả về giá trị thay thế. `handle` luôn chạy, nhận cả kết quả (có thể null) lẫn exception (có thể null), nên dùng được để biến đổi kết quả trong cả hai trường hợp.
</details>

## Thực hành

### 1. Đoán kết quả



```java title="FuturePredict.java"
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;

public class FuturePredict {
    static CompletableFuture<Integer> ok(int x) { return CompletableFuture.completedFuture(x); }
    static CompletableFuture<Integer> bad() { return CompletableFuture.failedFuture(new IllegalStateException("hỏng")); }

    public static void main(String[] args) {
        System.out.println(ok(1).thenApply(x -> x + 1).thenCombine(ok(10), Integer::sum).join());   // (1)
        System.out.println(bad().thenApply(x -> { System.out.println("có chạy không?"); return x; })
                .exceptionally(e -> -1).join());                                                    // (2)
        System.out.println(ok(5).exceptionally(e -> -1).thenApply(x -> x * 2).join());              // (3)
        System.out.println(bad().handle((v, e) -> e == null ? "ok" : "lỗi " + e.getMessage()).join()); // (4)
        try {
            bad().whenComplete((v, e) -> System.out.println("thấy lỗi: " + (e != null))).join();    // (5)
        } catch (CompletionException e) {
            System.out.println("join ném, nguyên nhân: " + e.getCause().getMessage());              // (6)
        }
        CompletableFuture<Integer> never = new CompletableFuture<>();
        System.out.println(never.isDone() + " " + never.getNow(0) + " " + never.complete(9) + " " + never.complete(10)
                + " " + never.join());                                                              // (7)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
12
-1
10
lỗi hỏng
thấy lỗi: true
join ném, nguyên nhân: hỏng
false 0 true false 9
```

- (2) Khi có lỗi, các bước `thenApply` bị bỏ qua cho tới bước xử lý lỗi đầu tiên.
- (3) Không lỗi thì `exceptionally` bị bỏ qua.
- (4) `handle` chạy trong cả hai trường hợp và **thay** được kết quả.
- (5), (6) `whenComplete` chỉ nhìn thấy kết quả, không thay đổi. Lỗi vẫn đi tiếp và `join()` bọc nó trong `CompletionException`.
- (7) Chỉ lần `complete` đầu tiên có tác dụng.
</details>

### 2. Sửa lỗi

Bốn lời gọi, mỗi lời gọi 300 ms, trên pool 4 thread nhưng mất hơn 1 giây.

```java title="JoinInStream.java"
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class JoinInStream {
    static int price(int id) {
        try {
            Thread.sleep(300);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        return id * 10;
    }

    public static void main(String[] args) {
        try (ExecutorService io = Executors.newFixedThreadPool(4)) {
            long start = System.nanoTime();
            List<Integer> prices = List.of(1, 2, 3, 4).stream()
                    .map(id -> CompletableFuture.supplyAsync(() -> price(id), io))
                    .map(CompletableFuture::join)
                    .toList();
            long ms = (System.nanoTime() - start) / 1_000_000;
            System.out.println(prices + (ms < 900 ? " chạy song song" : " chạy tuần tự"));
        }
    }
}
```

<details>
<summary>Lời giải</summary>

Stream xử lý từng phần tử đi hết pipeline rồi mới tới phần tử sau. Vì vậy lời gọi thứ hai chỉ bắt đầu khi `join()` của lời gọi đầu đã xong. Gom các `CompletableFuture` vào list trước, rồi mới `join()`.

```java
List<CompletableFuture<Integer>> futures = List.of(1, 2, 3, 4).stream()
        .map(id -> CompletableFuture.supplyAsync(() -> price(id), io))
        .toList();                       // khởi động hết cả 4 trước
List<Integer> prices = futures.stream().map(CompletableFuture::join).toList();
```
</details>

### 3. Tự viết

Viết `all`: gộp danh sách future thành một future chứa danh sách kết quả. Viết thêm `withFallback`: lỗi **hoặc** quá hạn thì dùng giá trị thay thế.

```java title="FutureTools.java"
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;

public class FutureTools {
    static <T> CompletableFuture<List<T>> all(List<CompletableFuture<T>> futures) {
        return CompletableFuture.completedFuture(List.of());    // TODO
    }

    static <T> CompletableFuture<T> withFallback(CompletableFuture<T> f, long timeoutMs, T fallback) {
        return f.completeOnTimeout(null, timeoutMs, TimeUnit.MILLISECONDS).exceptionally(e -> null);    // TODO
    }

    public static void main(String[] args) {
        CompletableFuture<String> a = new CompletableFuture<>(), b = new CompletableFuture<>();
        CompletableFuture<List<String>> both = all(List.of(a, b));
        b.complete("B");
        check("chưa xong khi còn thiếu một", false, both.isDone());
        a.complete("A");
        check("đủ cả hai, đúng thứ tự", List.of("A", "B"), both.join());
        check("một cái lỗi thì cả nhóm lỗi", true,
                all(List.of(a, CompletableFuture.<String>failedFuture(new IllegalStateException()))).isCompletedExceptionally());

        check("thành công", "A", withFallback(a, 100, "dự phòng").join());
        check("lỗi", "dự phòng",
                withFallback(CompletableFuture.failedFuture(new IllegalStateException()), 100, "dự phòng").join());
        CompletableFuture<String> never = new CompletableFuture<>();
        check("quá hạn", "dự phòng", withFallback(never, 100, "dự phòng").join());
        check("future gốc không bị đụng tới", false, never.isDone());
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- `allOf` trả về `CompletableFuture<Void>`. Khi nó xong thì `join()` từng future không phải chờ nữa.
- `completeOnTimeout` hoàn thành **chính** future được gọi. `copy()` tạo một future riêng.
</details>

<details>
<summary>Lời giải</summary>

Hết thời gian chờ không có nghĩa là công việc phía sau dừng lại: nó vẫn chạy trên thread của nó. Lời gọi HTTP hay database vẫn cần đặt timeout riêng.

```java
static <T> CompletableFuture<List<T>> all(List<CompletableFuture<T>> futures) {
    return CompletableFuture.allOf(futures.toArray(new CompletableFuture<?>[0]))
            .thenApply(v -> futures.stream().map(CompletableFuture::join).toList());
}

static <T> CompletableFuture<T> withFallback(CompletableFuture<T> f, long timeoutMs, T fallback) {
    return f.copy()                       // không làm thay đổi future của bên gọi
            .completeOnTimeout(fallback, timeoutMs, TimeUnit.MILLISECONDS)
            .exceptionally(e -> fallback);
}
```
</details>

## Tóm tắt 30 giây

> `CompletableFuture` cho phép nối các bước bất đồng bộ thay vì chặn ở `Future.get()`. `supplyAsync` bắt đầu việc, `thenApply` biến đổi kết quả (như `map`), `thenCompose` nối thêm một bước bất đồng bộ khác (như `flatMap`), `thenCombine` gộp hai kết quả, `allOf` chờ tất cả. Xử lý lỗi bằng `exceptionally`, `handle`, `whenComplete`, và đặt timeout bằng `orTimeout`/`completeOnTimeout`. Không truyền executor thì task chạy trên common pool rất nhỏ, nên việc chờ IO phải dùng executor riêng.

## Nguồn tham khảo

- [Tài liệu Java 21: CompletableFuture](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html)
