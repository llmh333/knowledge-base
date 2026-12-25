---
title: "CompletableFuture"
description: Hạn chế của Future, tạo CompletableFuture với supplyAsync, nối các bước thenApply, thenCompose, thenCombine, allOf, xử lý lỗi với exceptionally và handle, timeout, chọn executor.
tags: [concurrency, interview]
---

:::note
Jenkov không có bài riêng về `CompletableFuture`. Bài này được viết bổ sung vì đây là chủ đề rất hay gặp khi phỏng vấn backend.
:::

## Câu hỏi phỏng vấn thường gặp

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

:::caution[Bẫy phỏng vấn: executor mặc định]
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

## Tóm tắt 30 giây

> `CompletableFuture` cho phép nối các bước bất đồng bộ thay vì chặn ở `Future.get()`. `supplyAsync` bắt đầu việc, `thenApply` biến đổi kết quả (như `map`), `thenCompose` nối thêm một bước bất đồng bộ khác (như `flatMap`), `thenCombine` gộp hai kết quả, `allOf` chờ tất cả. Xử lý lỗi bằng `exceptionally`, `handle`, `whenComplete`, và đặt timeout bằng `orTimeout`/`completeOnTimeout`. Không truyền executor thì task chạy trên common pool rất nhỏ, nên việc chờ IO phải dùng executor riêng.

## Nguồn tham khảo

- [Tài liệu Java 21: CompletableFuture](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html)
