---
title: "CountDownLatch, CyclicBarrier, Semaphore"
sidebar_label: CountDownLatch, CyclicBarrier, Semaphore
description: Các công cụ phối hợp thread, CountDownLatch để chờ nhiều việc xong, CyclicBarrier để các thread hẹn gặp nhau, Semaphore để giới hạn số thread truy cập cùng lúc.
tags: [concurrency, interview]
---

## Câu hỏi phỏng vấn thường gặp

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

## Tóm tắt 30 giây

> `CountDownLatch` cho một thread chờ cho tới khi các thread khác `countDown()` đủ số lần, và chỉ dùng được một lần. `CyclicBarrier` cho N thread chờ lẫn nhau tại một điểm, có thể kèm hành động khi đủ người, và dùng lại được. `Semaphore` có N giấy phép để giới hạn số thread truy cập tài nguyên cùng lúc, không có khái niệm chủ sở hữu như lock. Luôn đặt `countDown()` và `release()` trong `finally`, và dùng `await` có timeout.

## Nguồn tham khảo

- [Jenkov: CountDownLatch](https://jenkov.com/tutorials/java-util-concurrent/countdownlatch.html)
- [Jenkov: CyclicBarrier](https://jenkov.com/tutorials/java-util-concurrent/cyclicbarrier.html)
- [Jenkov: Semaphore](https://jenkov.com/tutorials/java-util-concurrent/semaphore.html)
- [Jenkov: Semaphores](https://jenkov.com/tutorials/java-concurrency/semaphores.html)
