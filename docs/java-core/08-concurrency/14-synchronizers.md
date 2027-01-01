---
title: "CountDownLatch, CyclicBarrier, Semaphore"
sidebar_label: CountDownLatch, CyclicBarrier, Semaphore
description: Các công cụ phối hợp thread, CountDownLatch để chờ nhiều việc xong, CyclicBarrier để các thread hẹn gặp nhau, Semaphore để giới hạn số thread truy cập cùng lúc.
tags: [concurrency]
---

## Câu hỏi tự hỏi

- `CountDownLatch` và `CyclicBarrier` khác nhau thế nào?
- Giới hạn chỉ cho tối đa 10 thread gọi một API bên ngoài cùng lúc như thế nào?
- `Semaphore` khác `Lock` thế nào?

## Ba công cụ, ba mục đích

| Công cụ | Ý tưởng | Ví dụ đời thường |
|---|---|---|
| `CountDownLatch` | Một (hoặc nhiều) thread **chờ** cho tới khi bộ đếm về 0 | Chờ đủ 3 dịch vụ khởi động xong mới mở cửa nhận request |
| `CyclicBarrier` | N thread **hẹn gặp nhau** tại một điểm, đủ N người mới cùng đi tiếp | Nhóm bạn hẹn ở cổng, đủ người mới cùng vào |
| `Semaphore` | Có N **giấy phép**, ai lấy được mới được vào | Bãi đỗ xe có N chỗ |

## CountDownLatch

- Khởi tạo với một số đếm `n`.
- Các thread làm việc gọi `countDown()` khi xong (giảm 1).
- Thread chờ gọi `await()`, bị chặn cho tới khi số đếm về 0.
- **Dùng một lần**: số đếm về 0 rồi thì không đặt lại được.

## CyclicBarrier

- Khởi tạo với số thread `n`, có thể kèm một **hành động** chạy khi đủ người.
- Mỗi thread gọi `await()` và bị chặn cho tới khi đủ `n` thread cùng gọi `await()`.
- **Dùng lại được** (cyclic): sau khi tất cả đi qua, barrier tự đặt lại cho vòng tiếp theo.
- Nếu một thread bị interrupt hoặc hết thời gian chờ, barrier bị **hỏng** (broken) và mọi thread đang chờ nhận `BrokenBarrierException`.

| | `CountDownLatch` | `CyclicBarrier` |
|---|---|---|
| Ai chờ | Thread **khác** chờ các thread làm việc | Các thread làm việc **chờ lẫn nhau** |
| Giảm số đếm bằng | `countDown()` (không chặn) | `await()` (chặn) |
| Dùng lại | Không | Có |
| Hành động khi đủ | Không | Có (`barrierAction`) |

## Semaphore

- Khởi tạo với số giấy phép `n`.
- `acquire()`: lấy một giấy phép, hết thì chờ. `tryAcquire(timeout)`: chờ có thời hạn.
- `release()`: trả giấy phép. **Luôn đặt trong `finally`**.
- Semaphore với `n = 1` hoạt động như một lock, nhưng **không có chủ sở hữu**: bất kỳ thread nào cũng `release()` được, kể cả thread không `acquire()`. Lock thì chỉ thread đang giữ mới được nhả. Vì vậy semaphore cũng dùng được để báo hiệu giữa các thread.
- `new Semaphore(n, true)`: công bằng, cấp phép theo thứ tự đến.

```java title="SynchronizersDemo.java"
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

public class SynchronizersDemo {
    static void sleep(long ms) {
        try { Thread.sleep(ms); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }

    public static void main(String[] args) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(10);

        // 1. CountDownLatch: chờ 3 dịch vụ khởi động xong
        CountDownLatch ready = new CountDownLatch(3);
        for (String service : new String[]{"database", "cache", "message queue"}) {
            pool.submit(() -> {
                sleep(100);
                System.out.println(service + " sẵn sàng");
                ready.countDown();
            });
        }
        boolean allReady = ready.await(5, TimeUnit.SECONDS);   // luôn nên có timeout
        System.out.println("Ứng dụng bắt đầu nhận request: " + allReady);

        // 2. CyclicBarrier: 3 worker tính xong từng giai đoạn rồi mới cùng sang giai đoạn sau
        AtomicInteger phase = new AtomicInteger(1);
        CyclicBarrier barrier = new CyclicBarrier(3,
                () -> System.out.println("== cả 3 worker xong giai đoạn " + phase.getAndIncrement()));
        CountDownLatch workersDone = new CountDownLatch(3);
        for (int w = 1; w <= 3; w++) {
            pool.submit(() -> {
                try {
                    for (int p = 0; p < 2; p++) {    // dùng lại barrier cho 2 giai đoạn
                        sleep(50);
                        barrier.await();
                    }
                } catch (Exception e) {
                    Thread.currentThread().interrupt();
                } finally {
                    workersDone.countDown();
                }
            });
        }
        workersDone.await(5, TimeUnit.SECONDS);

        // 3. Semaphore: tối đa 3 lời gọi tới API bên ngoài cùng lúc
        Semaphore permits = new Semaphore(3);
        AtomicInteger concurrent = new AtomicInteger();
        AtomicInteger maxConcurrent = new AtomicInteger();
        CountDownLatch callsDone = new CountDownLatch(10);
        for (int i = 0; i < 10; i++) {
            pool.submit(() -> {
                try {
                    permits.acquire();
                    try {
                        int now = concurrent.incrementAndGet();
                        maxConcurrent.accumulateAndGet(now, Math::max);
                        sleep(50);                   // giả lập gọi API
                        concurrent.decrementAndGet();
                    } finally {
                        permits.release();           // luôn trả giấy phép
                    }
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                } finally {
                    callsDone.countDown();
                }
            });
        }
        callsDone.await(5, TimeUnit.SECONDS);
        System.out.println("Số lời gọi đồng thời cao nhất: " + maxConcurrent.get());   // 3

        pool.shutdown();
    }
}
```

:::tip[Áp dụng thực tế]
- **`CountDownLatch`** rất hay dùng trong **test** đa luồng: cho nhiều thread cùng chờ một latch "xuất phát" để chúng bắt đầu đồng thời, rồi chờ một latch "về đích" để kiểm tra kết quả.
- **`Semaphore`** giới hạn số lời gọi đồng thời tới tài nguyên có hạn (API bên thứ ba có rate limit, connection có hạn). Đặc biệt cần khi dùng virtual thread, vì không còn pool nào giới hạn số việc chạy cùng lúc nữa.
- Với các trường hợp phức tạp hơn (số thread tham gia thay đổi theo thời gian), có **`Phaser`**, nhưng hiếm khi cần.
:::

## Tự kiểm tra

<details>
<summary>Một worker ném exception trước khi gọi countDown(). Thread đang await() sẽ thế nào?</summary>

Số đếm không bao giờ về 0, nên thread đang `await()` không có timeout sẽ **chờ mãi**. Luôn đặt `countDown()` trong `finally`, và dùng `await(timeout, unit)`.
</details>

<details>
<summary>Quên gọi release() sau khi acquire() thì chuyện gì xảy ra?</summary>

Giấy phép bị mất vĩnh viễn. Mỗi lần quên, semaphore còn ít giấy phép hơn, cho tới khi hết hẳn và mọi thread gọi `acquire()` đều chờ mãi. Luôn `release()` trong `finally`.
</details>

## Thực hành

### 1. Đoán kết quả



```java title="SyncPredict.java"
import java.util.concurrent.BrokenBarrierException;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

public class SyncPredict {
    public static void main(String[] args) throws Exception {
        CountDownLatch latch = new CountDownLatch(2);
        latch.countDown();
        System.out.println(latch.await(50, TimeUnit.MILLISECONDS) + " " + latch.getCount());  // (1)
        latch.countDown();
        latch.countDown();
        latch.await();
        System.out.println(latch.getCount());                                                 // (2)

        Semaphore s = new Semaphore(1);
        s.release();
        System.out.println(s.tryAcquire(2) + " " + s.tryAcquire());                           // (3)

        CyclicBarrier b = new CyclicBarrier(2);
        try {
            b.await(50, TimeUnit.MILLISECONDS);
        } catch (TimeoutException e) {
            System.out.println("hết giờ, barrier hỏng: " + b.isBroken());                     // (4)
        }
        try {
            b.await();
        } catch (BrokenBarrierException e) {
            System.out.println("không dùng tiếp được");                                       // (5)
        }
        b.reset();
        System.out.println(b.isBroken());                                                     // (6)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
false 1
0
true false
hết giờ, barrier hỏng: true
không dùng tiếp được
false
```

- (1) Hết thời gian chờ thì `await` trả về `false`, không ném exception. Quên kiểm tra kết quả này là lỗi hay gặp.
- (2) Đếm không xuống dưới 0. Latch đã mở thì `await` luôn qua ngay.
- (3) `Semaphore` không kiểm tra ai đã lấy giấy phép. `release()` thừa làm số giấy phép **tăng lên** 2.
- (4), (5) Một thread bỏ cuộc thì barrier hỏng cho tất cả, để các thread khác không chờ mãi. (6) `reset()` để dùng lại.
</details>

### 2. Sửa lỗi

Một việc bị lỗi làm `main` chờ tới hết thời gian.

```java title="LatchLeak.java"
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

public class LatchLeak {
    static void load(int part) {
        if (part == 2) throw new IllegalStateException("file hỏng");
    }

    public static void main(String[] args) throws InterruptedException {
        CountDownLatch done = new CountDownLatch(3);
        try (ExecutorService pool = Executors.newFixedThreadPool(3)) {
            for (int i = 1; i <= 3; i++) {
                int part = i;
                pool.submit(() -> {
                    load(part);
                    done.countDown();
                });
            }
            boolean finished = done.await(1, TimeUnit.SECONDS);
            System.out.println(finished ? "Mọi việc đã kết thúc" : "Hết giờ, còn thiếu " + done.getCount());
        }
    }
}
```

<details>
<summary>Lời giải</summary>

Exception làm thread bỏ qua `countDown()`. Đặt nó trong `finally` để đếm cả việc thành công lẫn thất bại.

Latch chỉ cho biết việc đã **kết thúc**, không cho biết có thành công không. Cần biết kết quả thì dùng `Future`.

```java
try {
    load(part);
} finally {
    done.countDown();
}
```
</details>

### 3. Tự viết

Viết `burst`: chạy `n` việc, **tất cả bắt đầu cùng lúc**, nhưng không quá `limit` việc ở trong phần chính cùng một thời điểm. Trả về sau khi mọi việc đã xong.

```java title="BurstDemo.java"
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Semaphore;
import java.util.concurrent.atomic.AtomicInteger;

public class BurstDemo {
    static void burst(int n, int limit, Runnable job) throws InterruptedException {
        for (int i = 0; i < n; i++) new Thread(job).start();    // TODO: chưa giới hạn, chưa chờ
    }

    public static void main(String[] args) throws InterruptedException {
        AtomicInteger running = new AtomicInteger(), max = new AtomicInteger(), finished = new AtomicInteger();
        burst(12, 3, () -> {
            max.accumulateAndGet(running.incrementAndGet(), Math::max);
            try {
                Thread.sleep(100);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
            running.decrementAndGet();
            finished.incrementAndGet();
        });
        check("mọi việc đã xong khi burst trả về", 12, finished.get());
        check("tối đa 3 việc cùng lúc", 3, max.get());

        Thread.setDefaultUncaughtExceptionHandler((t, e) -> { });    // không in lỗi cố ý bên dưới
        AtomicInteger tried = new AtomicInteger();
        burst(5, 1, () -> {
            tried.incrementAndGet();
            throw new IllegalStateException("lỗi cố ý");
        });
        check("việc lỗi vẫn trả giấy phép, không bị treo", 5, tried.get());
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- Một latch đếm 1 làm cổng xuất phát, một latch đếm `n` để chờ kết thúc, một `Semaphore` để giới hạn.
- `release()` và `countDown()` đều nằm trong `finally`, nhưng ở hai khối khác nhau.
</details>

<details>
<summary>Lời giải</summary>

Chỉ `release()` khi đã `acquire()` thành công. Nếu gộp cả hai vào một `finally` chung, thread bị ngắt lúc đang chờ sẽ trả một giấy phép nó chưa từng có.

Cổng xuất phát chung rất hữu ích khi viết test để tìm race condition.

```java
CountDownLatch start = new CountDownLatch(1);
CountDownLatch done = new CountDownLatch(n);
Semaphore permits = new Semaphore(limit);
for (int i = 0; i < n; i++) {
    new Thread(() -> {
        try {
            start.await();
            permits.acquire();
            try {
                job.run();
            } finally {
                permits.release();
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } finally {
            done.countDown();
        }
    }).start();
}
start.countDown();          // mở cổng cho tất cả
done.await();
```
</details>

## Tóm tắt 30 giây

> `CountDownLatch` cho một thread chờ cho tới khi các thread khác `countDown()` đủ số lần, và chỉ dùng được một lần. `CyclicBarrier` cho N thread chờ lẫn nhau tại một điểm, có thể kèm hành động khi đủ người, và dùng lại được. `Semaphore` có N giấy phép để giới hạn số thread truy cập tài nguyên cùng lúc, không có khái niệm chủ sở hữu như lock. Luôn đặt `countDown()` và `release()` trong `finally`, và dùng `await` có timeout.

## Nguồn tham khảo

- [Jenkov: CountDownLatch](https://jenkov.com/tutorials/java-util-concurrent/countdownlatch.html)
- [Jenkov: CyclicBarrier](https://jenkov.com/tutorials/java-util-concurrent/cyclicbarrier.html)
- [Jenkov: Semaphore](https://jenkov.com/tutorials/java-util-concurrent/semaphore.html)
- [Jenkov: Semaphores](https://jenkov.com/tutorials/java-concurrency/semaphores.html)
