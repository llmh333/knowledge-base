---
title: "Thread pool và ExecutorService"
sidebar_label: ExecutorService
description: Vì sao cần thread pool, ExecutorService, Runnable và Callable, Future, ThreadPoolExecutor bên trong (core, max, queue, rejection policy), các loại pool trong Executors và bẫy của chúng, shutdown đúng cách, task định kỳ.
tags: [concurrency]
---

## Câu hỏi tự hỏi

- Tại sao dùng thread pool thay vì tạo thread mới cho mỗi việc?
- `Runnable` và `Callable` khác nhau thế nào? `execute()` và `submit()` khác nhau thế nào?
- Giải thích các tham số của `ThreadPoolExecutor`. Một task mới được xử lý theo thứ tự nào?
- Tại sao không nên dùng `Executors.newFixedThreadPool()` hay `newCachedThreadPool()` trong production?
- Chọn kích thước thread pool thế nào?

## Vì sao cần thread pool?

- **Tạo thread tốn kém**: mỗi platform thread cần stack riêng và một lời gọi hệ điều hành.
- **Không giới hạn số thread thì sập**: 10.000 request tạo 10.000 thread sẽ làm hết bộ nhớ hoặc khiến CPU chỉ lo chuyển qua lại giữa các thread.

Thread pool tạo sẵn **một số lượng thread cố định**, cho chúng **dùng lại** để chạy lần lượt các task lấy từ một **hàng đợi**.

## ExecutorService: giao việc, không quản lý thread

```java
ExecutorService pool = Executors.newFixedThreadPool(4);
pool.execute(() -> System.out.println("Runnable, không có kết quả"));   // không trả về gì
Future<Integer> f = pool.submit(() -> 1 + 1);                           // Callable, trả về Future
Integer result = f.get();                                               // chặn cho tới khi có kết quả
```

| | `Runnable` | `Callable<V>` |
|---|---|---|
| Method | `void run()` | `V call() throws Exception` |
| Trả về kết quả | Không | Có |
| Ném checked exception | Không | Có |

| | `execute(Runnable)` | `submit(...)` |
|---|---|---|
| Trả về | `void` | `Future` |
| Exception trong task | Thread chết, exception được in ra (qua `UncaughtExceptionHandler`) | **Bị giữ trong `Future`**, chỉ lộ ra khi gọi `get()` |

:::caution[Bẫy: exception bị nuốt khi dùng submit]
Task được `submit` mà ném exception thì exception nằm im trong `Future`. Nếu không ai gọi `get()`, **lỗi biến mất không dấu vết**. Luôn bắt và log exception bên trong task, hoặc gọi `get()` để kiểm tra kết quả.
:::

### Future

| Method | Làm gì |
|---|---|
| `get()` | Chờ và lấy kết quả. Ném `ExecutionException` (bọc exception gốc) nếu task lỗi |
| `get(timeout, unit)` | Chờ có thời hạn, hết hạn thì ném `TimeoutException` |
| `isDone()` | Đã xong chưa (xong bình thường, lỗi, hoặc bị hủy) |
| `cancel(mayInterrupt)` | Hủy task, nếu đang chạy thì interrupt thread (khi truyền `true`) |

Ngoài ra `invokeAll(tasks)` chạy tất cả task và chờ tất cả xong.

## ThreadPoolExecutor bên trong

Mọi pool trong `Executors` đều là `ThreadPoolExecutor` với tham số khác nhau:

```java
new ThreadPoolExecutor(
    corePoolSize,      // số thread giữ lại thường trực
    maximumPoolSize,   // số thread tối đa
    keepAliveTime, unit,  // thread vượt quá core rảnh bao lâu thì bị hủy
    workQueue,         // hàng đợi chứa task chưa có thread chạy
    threadFactory,     // cách tạo thread (đặt tên!)
    rejectedHandler);  // làm gì khi không nhận thêm được task
```

**Thứ tự xử lý một task mới** (dễ nhầm và hay trả lời sai):

```mermaid
flowchart TB
  A["Task mới"] --> B{"Số thread < core?"}
  B -- Có --> C["Tạo thread mới để chạy"]
  B -- Không --> D{"Hàng đợi còn chỗ?"}
  D -- Có --> E["Đưa vào hàng đợi"]
  D -- Không --> F{"Số thread < max?"}
  F -- Có --> G["Tạo thêm thread"]
  F -- Không --> H["Từ chối (rejection policy)"]
```

Điểm bất ngờ: pool chỉ tạo thêm thread vượt quá `core` **khi hàng đợi đã đầy**. Nếu hàng đợi không giới hạn, `maximumPoolSize` **không bao giờ có tác dụng**.

**Rejection policy** (khi hàng đợi đầy và số thread đã đạt max):

| Policy | Hành vi |
|---|---|
| `AbortPolicy` (mặc định) | Ném `RejectedExecutionException` |
| `CallerRunsPolicy` | **Thread gọi `submit` tự chạy task**, nên tự động làm chậm bên gửi task (backpressure) |
| `DiscardPolicy` | Lặng lẽ bỏ task |
| `DiscardOldestPolicy` | Bỏ task cũ nhất trong hàng đợi rồi thử lại |

## Các pool có sẵn trong Executors và bẫy của chúng

| Factory method | Cấu hình | Bẫy |
|---|---|---|
| `newFixedThreadPool(n)` | core = max = n, hàng đợi **không giới hạn** | Task đến nhanh hơn xử lý thì hàng đợi phình ra, gây **OutOfMemoryError** |
| `newCachedThreadPool()` | core = 0, max = **vô hạn**, hàng đợi không chứa gì | Tải cao thì tạo **hàng nghìn thread** |
| `newSingleThreadExecutor()` | 1 thread, hàng đợi không giới hạn | Như fixed pool |
| `newScheduledThreadPool(n)` | Chạy task định kỳ hoặc sau một khoảng trễ | |
| `newVirtualThreadPerTaskExecutor()` (Java 21) | Mỗi task một virtual thread | Không giới hạn số task chạy cùng lúc, cần tự giới hạn khi gọi tài nguyên có hạn (dùng `Semaphore`) |

Vì vậy trong production, nên **tự tạo `ThreadPoolExecutor`** với hàng đợi có giới hạn, tên thread có ý nghĩa, và rejection policy rõ ràng. Trong Spring, dùng `ThreadPoolTaskExecutor` để cấu hình tương tự.

```java title="ExecutorDemo.java"
import java.util.List;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

public class ExecutorDemo {
    public static void main(String[] args) throws Exception {
        AtomicInteger seq = new AtomicInteger();
        ThreadFactory named = r -> new Thread(r, "order-worker-" + seq.incrementAndGet());

        ThreadPoolExecutor pool = new ThreadPoolExecutor(
                2, 4, 30, TimeUnit.SECONDS,
                new ArrayBlockingQueue<>(2),                  // hàng đợi CÓ giới hạn
                named,
                new ThreadPoolExecutor.CallerRunsPolicy());   // quá tải thì người gửi tự chạy

        for (int i = 1; i <= 8; i++) {
            int id = i;
            pool.execute(() -> {
                sleep(200);
                System.out.println("task " + id + " chạy trên " + Thread.currentThread().getName());
            });
        }
        // 2 task đầu tạo core thread, 2 task tiếp vào hàng đợi, 2 task nữa tạo thêm thread tới max = 4,
        // task 7 bị "từ chối" nên chạy luôn trên thread main (main bận 200 ms, tự chậm lại: backpressure);
        // lúc main chạy xong task 7, hàng đợi đã có chỗ nên task 8 được nhận bình thường

        // invokeAll và Future
        List<Callable<Integer>> jobs = List.of(() -> 1, () -> 2, () -> { throw new IllegalStateException("lỗi giả lập"); });
        for (Future<Integer> f : pool.invokeAll(jobs)) {
            try {
                System.out.println("kết quả " + f.get());
            } catch (ExecutionException e) {
                System.out.println("task lỗi: " + e.getCause().getMessage());  // exception gốc nằm trong getCause()
            }
        }

        // shutdown đúng cách
        pool.shutdown();                                       // không nhận task mới, chạy hết task đang có
        if (!pool.awaitTermination(5, TimeUnit.SECONDS)) {
            pool.shutdownNow();                                // interrupt các task còn chạy
        }

        // ScheduledExecutorService
        ScheduledExecutorService scheduler = Executors.newSingleThreadScheduledExecutor();
        AtomicInteger ticks = new AtomicInteger();
        scheduler.scheduleAtFixedRate(() -> System.out.println("tick " + ticks.incrementAndGet()), 0, 100, TimeUnit.MILLISECONDS);
        Thread.sleep(350);
        scheduler.shutdownNow();

        // Java 21: ExecutorService là AutoCloseable, close() chờ mọi task xong
        try (ExecutorService vexec = Executors.newVirtualThreadPerTaskExecutor()) {
            vexec.submit(() -> System.out.println("chạy trên virtual thread"));
        }
    }

    static void sleep(long ms) {
        try { Thread.sleep(ms); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }
}
```

### shutdown

| Method | Hành vi |
|---|---|
| `shutdown()` | Không nhận task mới, các task đã nhận vẫn chạy tới hết. **Không chờ** |
| `shutdownNow()` | Không nhận task mới, bỏ các task trong hàng đợi (trả về danh sách), interrupt các task đang chạy |
| `awaitTermination(t)` | Chờ tối đa `t` cho tới khi mọi task xong |
| `close()` (Java 19+) | `shutdown()` rồi chờ cho tới khi xong |

Quên `shutdown` thì các thread không phải daemon trong pool giữ JVM **không thoát được**.

### Task định kỳ

`scheduleAtFixedRate` chạy theo nhịp tính từ lúc **bắt đầu** lần trước, `scheduleWithFixedDelay` chờ một khoảng tính từ lúc lần trước **kết thúc**. Bẫy: task ném exception thì **các lần chạy sau bị hủy hết** mà không báo gì, nên luôn `try/catch` bên trong task định kỳ.

## Chọn kích thước pool

- **Việc nặng về CPU** (tính toán, mã hóa, nén): khoảng **số nhân CPU** (hoặc cộng thêm 1). Nhiều thread hơn chỉ tốn thêm chi phí chuyển đổi.
- **Việc chờ IO nhiều** (gọi database, API): nhiều hơn số nhân. Công thức tham khảo: `số nhân × (1 + thời gian chờ / thời gian tính toán)`. Với Java 21, cân nhắc dùng virtual thread thay vì pool lớn.
- Luôn kiểm chứng bằng đo đạc thực tế (load test), vì công thức chỉ là điểm bắt đầu.

## Tự kiểm tra

<details>
<summary>Pool có core = 5, max = 20, hàng đợi LinkedBlockingQueue không giới hạn. Khi tải cao, pool có bao nhiêu thread?</summary>

Tối đa **5**. Pool chỉ tạo thêm thread vượt core khi hàng đợi đầy, mà hàng đợi không giới hạn thì không bao giờ đầy. `maximumPoolSize = 20` không có tác dụng, và hàng đợi cứ phình ra.
</details>

<details>
<summary>Gọi future.get() không có timeout trong code xử lý request có rủi ro gì?</summary>

Nếu task bị treo (ví dụ API bên ngoài không trả lời), thread xử lý request bị chặn mãi. Nhiều request như vậy sẽ chiếm hết thread của server. Luôn dùng `get(timeout, unit)` và đặt timeout cho cả các lời gọi mạng bên trong task.
</details>

## Thực hành

### 1. Đoán kết quả

Pool có 1 core thread, tối đa 3 thread, hàng đợi 2 chỗ. Gửi lần lượt 7 task, không task nào kết thúc trong lúc gửi.

```java title="PoolPredict.java"
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

public class PoolPredict {
    public static void main(String[] args) {
        ThreadPoolExecutor pool = new ThreadPoolExecutor(1, 3, 10, TimeUnit.SECONDS, new ArrayBlockingQueue<>(2));
        CountDownLatch finish = new CountDownLatch(1);
        for (int i = 1; i <= 7; i++) {
            String note = "nhận";
            try {
                pool.execute(() -> {
                    try { finish.await(); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
                });
            } catch (RejectedExecutionException e) {
                note = "TỪ CHỐI";
            }
            System.out.println("task " + i + ": " + note + ", thread=" + pool.getPoolSize()
                    + ", chờ=" + pool.getQueue().size());
        }
        finish.countDown();
        pool.shutdown();
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
task 1: nhận, thread=1, chờ=0
task 2: nhận, thread=1, chờ=1
task 3: nhận, thread=1, chờ=2
task 4: nhận, thread=2, chờ=2
task 5: nhận, thread=3, chờ=2
task 6: TỪ CHỐI, thread=3, chờ=2
task 7: TỪ CHỐI, thread=3, chờ=2
```

Thứ tự là: đủ core thread, rồi **đầy hàng đợi**, rồi mới tạo thêm thread, cuối cùng là từ chối. Nhiều người tưởng pool tạo đủ 3 thread trước rồi mới xếp hàng.

Hệ quả: hàng đợi không giới hạn thì `maximumPoolSize` không bao giờ có tác dụng.
</details>

### 2. Sửa lỗi

Việc kiểm tra định kỳ dừng hẳn sau một lần lỗi, không có thông báo nào.

```java title="SilentStop.java"
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

public class SilentStop {
    static final AtomicInteger runs = new AtomicInteger();

    static void healthCheck() {
        if (runs.incrementAndGet() == 2) throw new IllegalStateException("mất kết nối");
    }

    public static void main(String[] args) throws InterruptedException {
        ScheduledExecutorService scheduler = Executors.newScheduledThreadPool(1);
        scheduler.scheduleAtFixedRate(SilentStop::healthCheck, 0, 50, TimeUnit.MILLISECONDS);
        Thread.sleep(1000);
        scheduler.shutdownNow();
        System.out.println(runs.get() > 5 ? "Vẫn chạy đều" : "Chỉ chạy " + runs.get() + " lần rồi dừng");
    }
}
```

<details>
<summary>Lời giải</summary>

Theo tài liệu của `scheduleAtFixedRate`, một lần chạy ném exception thì các lần sau bị hủy. Exception nằm trong `Future` mà không ai đọc. Task định kỳ phải tự bắt exception và ghi log.

```java
scheduler.scheduleAtFixedRate(() -> {
    try {
        healthCheck();
    } catch (RuntimeException e) {
        System.out.println("Lỗi kiểm tra: " + e.getMessage());
    }
}, 0, 50, TimeUnit.MILLISECONDS);
```
</details>

### 3. Tự viết

Viết `mapParallel`: áp dụng hàm cho từng phần tử trên tối đa `threads` thread, giữ đúng thứ tự. Nếu hàm ném `RuntimeException` thì bên gọi nhận được **chính exception đó**. Pool luôn được đóng.

```java title="MapParallel.java"
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Function;

public class MapParallel {
    static <T, R> List<R> mapParallel(List<T> items, int threads, Function<T, R> f) throws InterruptedException {
        return List.of();    // TODO
    }

    static void sleep(long ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    public static void main(String[] args) throws InterruptedException {
        check("giữ thứ tự", List.of(30, 10, 20), mapParallel(List.of(3, 1, 2), 3, x -> {
            sleep(x * 20L);
            return x * 10;
        }));
        AtomicInteger running = new AtomicInteger(), max = new AtomicInteger();
        mapParallel(List.of(1, 2, 3, 4, 5, 6), 2, x -> {
            max.accumulateAndGet(running.incrementAndGet(), Math::max);
            sleep(100);
            running.decrementAndGet();
            return x;
        });
        check("tối đa 2 việc cùng lúc", 2, max.get());
        String error = "không lỗi";
        try {
            mapParallel(List.of(1, 0), 2, x -> 10 / x);
        } catch (RuntimeException e) {
            error = e.getClass().getSimpleName();
        }
        check("nhận exception gốc", "ArithmeticException", error);
        check("danh sách rỗng", List.of(), mapParallel(List.<Integer>of(), 2, x -> x));
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- `invokeAll` trả về danh sách `Future` theo đúng thứ tự task.
- `future.get()` bọc lỗi trong `ExecutionException`, exception gốc nằm ở `getCause()`.
- Từ Java 19, `ExecutorService` dùng được với try-with-resources.
</details>

<details>
<summary>Lời giải</summary>

Tạo pool mới mỗi lần gọi thì tiện nhưng tốn kém. Trong ứng dụng thật, pool thường được tạo một lần và truyền vào.

```java
try (ExecutorService pool = Executors.newFixedThreadPool(threads)) {
    List<Callable<R>> tasks = new ArrayList<>();
    for (T item : items) tasks.add(() -> f.apply(item));
    List<R> results = new ArrayList<>();
    for (Future<R> future : pool.invokeAll(tasks)) results.add(future.get());
    return results;
} catch (ExecutionException e) {
    if (e.getCause() instanceof RuntimeException original) throw original;
    throw new IllegalStateException(e.getCause());
}
```
</details>

## Tóm tắt 30 giây

> Thread pool dùng lại một số lượng thread giới hạn để chạy các task lấy từ hàng đợi, tránh chi phí tạo thread và tránh tạo quá nhiều thread. `submit` trả về `Future` và giữ exception bên trong nó, `execute` thì không. `ThreadPoolExecutor` xử lý task mới theo thứ tự: chưa đủ core thì tạo thread, rồi đưa vào hàng đợi, hàng đợi đầy mới tạo thêm thread tới max, sau đó là từ chối. `newFixedThreadPool` có hàng đợi không giới hạn, `newCachedThreadPool` có số thread không giới hạn, nên trong production hãy tự cấu hình. Luôn `shutdown` pool.

## Nguồn tham khảo

- [Jenkov: Thread Pools](https://jenkov.com/tutorials/java-concurrency/thread-pools.html)
- [Jenkov: Java ExecutorService](https://jenkov.com/tutorials/java-util-concurrent/executorservice.html)
- [Jenkov: Java Callable](https://jenkov.com/tutorials/java-util-concurrent/java-callable.html)
- [Jenkov: Java Future](https://jenkov.com/tutorials/java-util-concurrent/java-future.html)
- [Jenkov: ThreadPoolExecutor](https://jenkov.com/tutorials/java-util-concurrent/threadpoolexecutor.html)
- [Jenkov: ScheduledExecutorService](https://jenkov.com/tutorials/java-util-concurrent/scheduledexecutorservice.html)
