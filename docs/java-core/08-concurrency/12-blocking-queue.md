---
title: "BlockingQueue và Producer-Consumer"
sidebar_label: BlockingQueue
description: Mẫu producer-consumer và lợi ích, BlockingQueue với bốn nhóm method, ArrayBlockingQueue, LinkedBlockingQueue và các cài đặt khác, backpressure, poison pill.
tags: [concurrency]
---

## Câu hỏi tự hỏi

- Viết producer-consumer bằng Java.
- `BlockingQueue` có những method nào? `put`/`take` khác `offer`/`poll` thế nào?
- `ArrayBlockingQueue` và `LinkedBlockingQueue` khác nhau thế nào?

## Mẫu producer-consumer

Một hoặc nhiều **producer** tạo ra việc cần làm và đưa vào hàng đợi. Một hoặc nhiều **consumer** lấy việc ra xử lý. Hai bên không cần biết nhau, chỉ biết hàng đợi.

Lợi ích:
- **Giảm độ trễ cho thread phía trước**: thread nhận request chỉ cần đưa việc vào hàng đợi rồi trả lời ngay, việc nặng (gửi email, tạo báo cáo) được xử lý sau.
- **Cân bằng tải**: nhiều consumer cùng lấy việc từ một hàng đợi, ai rảnh thì lấy.
- **Backpressure** (chống quá tải): hàng đợi có giới hạn, khi đầy thì producer bị chặn lại hoặc bị từ chối, thay vì để việc dồn lên vô hạn rồi hết bộ nhớ.

Đây cũng là ý tưởng của message queue như Kafka hay RabbitMQ, chỉ khác là ở mức nhiều ứng dụng thay vì nhiều thread.

## BlockingQueue: hàng đợi biết chờ

`BlockingQueue` là `Queue` thread-safe, có thêm khả năng **chờ**: lấy từ hàng đợi rỗng thì chờ tới khi có phần tử, thêm vào hàng đợi đầy thì chờ tới khi có chỗ.

| Thao tác | Ném exception | Trả về giá trị đặc biệt | **Chặn (chờ)** | Chờ có thời hạn |
|---|---|---|---|---|
| Thêm | `add(e)` | `offer(e)` → `false` | **`put(e)`** | `offer(e, time, unit)` |
| Lấy ra | `remove()` | `poll()` → `null` | **`take()`** | `poll(time, unit)` |
| Xem | `element()` | `peek()` → `null` | | |

`BlockingQueue` **không cho phép phần tử `null`**, vì `poll` dùng `null` để báo "hết hạn chờ mà không có gì". `drainTo(collection)` lấy hết các phần tử hiện có ra một lần, tiện cho việc xử lý theo lô.

## Các cài đặt

| Class | Đặc điểm |
|---|---|
| `ArrayBlockingQueue` | Mảng, **bắt buộc có giới hạn**, một lock chung cho cả thêm và lấy |
| `LinkedBlockingQueue` | Danh sách liên kết, giới hạn **tùy chọn** (mặc định `Integer.MAX_VALUE`, coi như không giới hạn), **hai lock** riêng cho đầu và cuối nên thêm và lấy chạy song song được |
| `PriorityBlockingQueue` | Lấy ra theo độ ưu tiên, không giới hạn |
| `DelayQueue` | Phần tử chỉ được lấy ra sau khi hết thời gian trễ của nó (hàng đợi hẹn giờ) |
| `SynchronousQueue` | **Không có chỗ chứa**: mỗi `put` phải chờ một `take` nhận trực tiếp. Dùng trong `newCachedThreadPool` |
| `LinkedTransferQueue` | Producer có thể chờ cho tới khi consumer nhận được hàng |

```java title="ProducerConsumerDemo.java"
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

public class ProducerConsumerDemo {
    record Email(String to) {}
    static final Email POISON_PILL = new Email("__STOP__");   // tín hiệu báo consumer dừng

    public static void main(String[] args) throws InterruptedException {
        BlockingQueue<Email> queue = new ArrayBlockingQueue<>(3);   // có giới hạn: backpressure
        AtomicInteger sent = new AtomicInteger();
        int consumers = 2;

        ExecutorService pool = Executors.newFixedThreadPool(consumers + 1);

        // Producer
        pool.submit(() -> {
            try {
                for (int i = 1; i <= 10; i++) {
                    queue.put(new Email("user" + i + "@mail.com"));   // đầy thì CHỜ
                }
                for (int i = 0; i < consumers; i++) queue.put(POISON_PILL);  // mỗi consumer một viên
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
            return null;
        });

        // Consumers
        for (int c = 0; c < consumers; c++) {
            pool.submit(() -> {
                try {
                    while (true) {
                        Email email = queue.take();                   // rỗng thì CHỜ
                        if (email == POISON_PILL) break;
                        Thread.sleep(20);                             // giả lập gửi email
                        sent.incrementAndGet();
                    }
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
                return null;
            });
        }

        pool.shutdown();
        pool.awaitTermination(10, TimeUnit.SECONDS);
        System.out.println("đã gửi " + sent.get() + " email, hàng đợi còn " + queue.size());  // 10, 0

        // offer có thời hạn: không chờ mãi khi hàng đợi đầy
        BlockingQueue<Integer> small = new ArrayBlockingQueue<>(1);
        small.offer(1);
        boolean accepted = small.offer(2, 100, TimeUnit.MILLISECONDS);
        System.out.println("nhận thêm được không? " + accepted);    // false
    }
}
```

**Poison pill** là một phần tử đặc biệt báo cho consumer biết "hết việc, dừng lại". Có N consumer thì phải gửi N viên. Cách khác là `shutdownNow()` để interrupt các consumer đang chờ ở `take()`.

:::caution[Bẫy thường gặp]
- `new LinkedBlockingQueue<>()` không truyền giới hạn thì gần như **không giới hạn**, nên mất tác dụng backpressure, và có thể gây `OutOfMemoryError` khi producer nhanh hơn consumer. Đây chính là hàng đợi bên trong `Executors.newFixedThreadPool`.
- Hàng đợi trong bộ nhớ sẽ **mất hết dữ liệu** khi ứng dụng khởi động lại. Việc quan trọng (thanh toán, gửi email xác nhận) cần message queue bền vững (Kafka, RabbitMQ) hoặc lưu vào database.
:::

## Tự kiểm tra

<details>
<summary>Tại sao LinkedBlockingQueue thường có throughput cao hơn ArrayBlockingQueue?</summary>

`LinkedBlockingQueue` dùng hai lock riêng (một cho đầu lấy ra, một cho cuối thêm vào), nên producer và consumer ít khi phải chờ nhau. `ArrayBlockingQueue` dùng một lock cho cả hai. Đổi lại, `LinkedBlockingQueue` tạo một node mới cho mỗi phần tử, nên tạo nhiều rác hơn.
</details>

<details>
<summary>Consumer đang chờ ở queue.take() thì làm sao dừng nó?</summary>

Gửi poison pill, hoặc interrupt thread đó (`take()` sẽ ném `InterruptedException`), ví dụ bằng `executor.shutdownNow()`.
</details>

## Thực hành

### 1. Đoán kết quả



```java title="QueuePredict.java"
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.SynchronousQueue;
import java.util.concurrent.TimeUnit;

public class QueuePredict {
    public static void main(String[] args) throws InterruptedException {
        BlockingQueue<Integer> q = new ArrayBlockingQueue<>(3);
        System.out.println(q.offer(1) + " " + q.add(2) + " " + q.offer(3) + " " + q.offer(4));  // (1)
        try {
            q.add(5);
        } catch (IllegalStateException e) {
            System.out.println("add ném: " + e.getMessage());                                   // (2)
        }
        System.out.println(q.remainingCapacity() + " " + q.peek() + " " + q.take());            // (3)
        List<Integer> out = new ArrayList<>();
        System.out.println(q.drainTo(out, 10) + " " + out + " " + q.size());                    // (4)
        System.out.println(q.poll() + " " + q.poll(50, TimeUnit.MILLISECONDS));                 // (5)
        System.out.println(new SynchronousQueue<Integer>().offer(1));                           // (6)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
true true true false
add ném: Queue full
0 1 1
2 [2, 3] 0
null null
false
```

- (1), (2) Khi đầy: `offer` trả về `false`, `add` ném exception, còn `put` sẽ chờ.
- (4) `drainTo` lấy nhiều phần tử một lần, không chờ nếu thiếu.
- (5) Khi rỗng: `poll()` trả về `null` ngay, bản có thời hạn thì chờ hết hạn mới trả về `null`, còn `take` chờ mãi.
- (6) `SynchronousQueue` không chứa được phần tử nào. `offer` chỉ thành công khi có thread đang chờ nhận.
</details>

### 2. Sửa lỗi

Có 3 consumer, nhưng khi hết việc chỉ một consumer dừng.

```java title="OnePill.java"
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.BlockingQueue;

public class OnePill {
    static final String STOP = new String("STOP");

    public static void main(String[] args) throws InterruptedException {
        BlockingQueue<String> queue = new ArrayBlockingQueue<>(10);
        List<Thread> consumers = new ArrayList<>();
        for (int i = 0; i < 3; i++) {
            Thread t = new Thread(() -> {
                try {
                    while (queue.take() != STOP) { }
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
            });
            t.setDaemon(true);
            consumers.add(t);
            t.start();
        }
        for (int i = 0; i < 5; i++) queue.put("việc " + i);
        queue.put(STOP);
        int alive = 0;
        for (Thread t : consumers) {
            t.join(500);
            if (t.isAlive()) alive++;
        }
        System.out.println("Consumer còn bị kẹt: " + alive + " (mong đợi 0)");
    }
}
```

<details>
<summary>Lời giải</summary>

Mỗi tín hiệu chỉ được một consumer lấy. Có hai cách: producer gửi đủ số tín hiệu bằng số consumer, hoặc consumer chuyền lại tín hiệu trước khi dừng. Cách sau không cần producer biết có bao nhiêu consumer.

`STOP` được so sánh bằng `==` và tạo bằng `new String`, nên một việc có tên "STOP" không bị hiểu nhầm là tín hiệu.

```java
while (queue.take() != STOP) { }
queue.put(STOP);           // chuyền lại cho consumer khác
```
</details>

### 3. Tự viết

Viết `takeBatch` để ghi database theo lô: chờ tới khi có phần tử đầu tiên, rồi gom thêm cho tới khi đủ `max` **hoặc** hết `maxWaitMs`.

```java title="BatchTaker.java"
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.TimeUnit;

public class BatchTaker {
    static <T> List<T> takeBatch(BlockingQueue<T> queue, int max, long maxWaitMs) throws InterruptedException {
        return List.of();    // TODO
    }

    static void later(long ms, Runnable r) {
        new Thread(() -> {
            try {
                Thread.sleep(ms);
            } catch (InterruptedException e) {
                return;
            }
            r.run();
        }).start();
    }

    public static void main(String[] args) throws InterruptedException {
        BlockingQueue<Integer> q = new ArrayBlockingQueue<>(100);
        q.addAll(List.of(1, 2, 3, 4, 5));
        check("đủ lô thì trả ngay", List.of(1, 2, 3), takeBatch(q, 3, 5000));
        check("thiếu thì trả phần đang có", List.of(4, 5), takeBatch(q, 3, 100));
        later(200, () -> q.add(6));
        check("chờ phần tử đầu tiên dù lâu hơn maxWait", List.of(6), takeBatch(q, 3, 50));
        q.add(7);
        later(100, () -> q.add(8));
        check("gom cả phần tử đến trong lúc chờ", List.of(7, 8), takeBatch(q, 2, 3000));
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- Dùng `take()` cho phần tử đầu, `poll(thời gian còn lại)` cho các phần tử sau.
- Tính một hạn chót chung. Nếu mỗi lần đều `poll(maxWaitMs)` thì tổng thời gian chờ có thể dài gấp nhiều lần.
</details>

<details>
<summary>Lời giải</summary>

Ghi 100 dòng trong một lô nhanh hơn nhiều so với 100 lần ghi lẻ. Giới hạn thời gian đảm bảo dữ liệu không nằm chờ quá lâu khi ít việc.

```java
List<T> batch = new ArrayList<>();
batch.add(queue.take());                       // chờ phần tử đầu tiên
long deadline = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(maxWaitMs);
while (batch.size() < max) {
    T item = queue.poll(deadline - System.nanoTime(), TimeUnit.NANOSECONDS);
    if (item == null) break;                   // hết thời gian gom
    batch.add(item);
}
return batch;
```
</details>

## Tóm tắt 30 giây

> Producer-consumer tách bên tạo việc và bên xử lý việc qua một hàng đợi, giúp giảm độ trễ, cân bằng tải và chống quá tải. `BlockingQueue` là hàng đợi thread-safe biết chờ: `put` chờ khi đầy, `take` chờ khi rỗng, còn `offer`/`poll` có phiên bản chờ có thời hạn. `ArrayBlockingQueue` bắt buộc có giới hạn và dùng một lock, `LinkedBlockingQueue` có giới hạn tùy chọn và dùng hai lock. Luôn đặt giới hạn để có backpressure, và dùng poison pill để dừng consumer.

## Nguồn tham khảo

- [Jenkov: Blocking Queues](https://jenkov.com/tutorials/java-concurrency/blocking-queues.html)
- [Jenkov: The Producer Consumer Pattern](https://jenkov.com/tutorials/java-concurrency/producer-consumer.html)
- [Jenkov: Java BlockingQueue](https://jenkov.com/tutorials/java-util-concurrent/blockingqueue.html)
- [Jenkov: ArrayBlockingQueue](https://jenkov.com/tutorials/java-util-concurrent/arrayblockingqueue.html)
- [Jenkov: LinkedBlockingQueue](https://jenkov.com/tutorials/java-util-concurrent/linkedblockingqueue.html)
