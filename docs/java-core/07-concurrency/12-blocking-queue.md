---
title: "BlockingQueue và Producer-Consumer"
sidebar_label: BlockingQueue
description: Mẫu producer-consumer và lợi ích, BlockingQueue với bốn nhóm method, ArrayBlockingQueue, LinkedBlockingQueue và các cài đặt khác, backpressure, poison pill.
tags: [concurrency, interview]
---

## Câu hỏi phỏng vấn thường gặp

- Viết producer-consumer bằng Java.
- `BlockingQueue` có những method nào? `put`/`take` khác `offer`/`poll` thế nào?
- `ArrayBlockingQueue` và `LinkedBlockingQueue` khác nhau thế nào?

## Mẫu producer-consumer

Một hoặc nhiều **producer** tạo ra việc cần làm và đưa vào hàng đợi. Một hoặc nhiều **consumer** lấy việc ra xử lý. Hai bên không cần biết nhau, chỉ biết hàng đợi.

Lợi ích Jenkov nêu:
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

:::caution[Bẫy phỏng vấn]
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

## Tóm tắt 30 giây

> Producer-consumer tách bên tạo việc và bên xử lý việc qua một hàng đợi, giúp giảm độ trễ, cân bằng tải và chống quá tải. `BlockingQueue` là hàng đợi thread-safe biết chờ: `put` chờ khi đầy, `take` chờ khi rỗng, còn `offer`/`poll` có phiên bản chờ có thời hạn. `ArrayBlockingQueue` bắt buộc có giới hạn và dùng một lock, `LinkedBlockingQueue` có giới hạn tùy chọn và dùng hai lock. Luôn đặt giới hạn để có backpressure, và dùng poison pill để dừng consumer.

## Nguồn tham khảo

- [Jenkov: Blocking Queues](https://jenkov.com/tutorials/java-concurrency/blocking-queues.html)
- [Jenkov: The Producer Consumer Pattern](https://jenkov.com/tutorials/java-concurrency/producer-consumer.html)
- [Jenkov: Java BlockingQueue](https://jenkov.com/tutorials/java-util-concurrent/blockingqueue.html)
- [Jenkov: ArrayBlockingQueue](https://jenkov.com/tutorials/java-util-concurrent/arrayblockingqueue.html)
- [Jenkov: LinkedBlockingQueue](https://jenkov.com/tutorials/java-util-concurrent/linkedblockingqueue.html)
