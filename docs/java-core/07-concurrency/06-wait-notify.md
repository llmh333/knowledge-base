---
title: "Thread signaling: wait() và notify()"
sidebar_label: wait và notify
description: Báo hiệu giữa các thread bằng wait, notify, notifyAll, vì sao phải gọi trong synchronized, missed signal, spurious wakeup và vòng lặp while, slipped condition, nested monitor lockout.
tags: [concurrency, interview]
---

## Câu hỏi phỏng vấn thường gặp

- `wait()`, `notify()`, `notifyAll()` dùng để làm gì? Tại sao chúng nằm trong `Object` chứ không phải `Thread`?
- Tại sao phải gọi `wait()` trong khối `synchronized`?
- Tại sao phải gọi `wait()` trong vòng lặp `while` chứ không phải `if`?
- `sleep()` và `wait()` khác nhau thế nào?

## Bản chất: một thread chờ, thread khác báo

Đôi khi một thread phải **chờ một điều kiện** (hàng đợi có dữ liệu, tài nguyên được trả lại) do thread khác tạo ra. Kiểm tra liên tục trong vòng lặp (busy waiting) thì tốn CPU. `wait`/`notify` cho phép thread **ngủ** cho tới khi được báo.

| Method | Làm gì |
|---|---|
| `obj.wait()` | **Nhả lock** của `obj` và ngủ cho tới khi được `notify` (hoặc bị interrupt) |
| `obj.notify()` | Đánh thức **một** thread bất kỳ đang `wait` trên `obj` |
| `obj.notifyAll()` | Đánh thức **tất cả** thread đang `wait` trên `obj` |

Chúng nằm trong `Object` vì việc chờ gắn với **monitor của một object** (điều kiện mà các thread cùng quan tâm), không gắn với một thread cụ thể.

**Phải gọi khi đang giữ lock của `obj`** (trong `synchronized (obj)`), nếu không sẽ ném `IllegalMonitorStateException`. Lý do: việc kiểm tra điều kiện và việc đi ngủ phải là một khối liền, nếu không thread kia có thể `notify` đúng vào khoảng giữa, và tín hiệu bị mất.

Một thread vừa được đánh thức **không chạy ngay**, mà phải chờ lấy lại lock. Thread gọi `notify` chỉ nhả lock khi ra khỏi khối `synchronized`.

## Hai cái bẫy: missed signal và spurious wakeup

- **Missed signal** (mất tín hiệu): nếu `notify()` được gọi **trước** khi có ai `wait()`, tín hiệu biến mất, và thread gọi `wait()` sau đó ngủ mãi. Cách sửa: lưu trạng thái vào một biến (`hasData`), và chỉ `wait` khi trạng thái đó chưa thỏa.
- **Spurious wakeup** (thức dậy không lý do): đặc tả Java cho phép thread thức dậy **mà không có ai notify**. Ngoài ra, khi dùng `notifyAll`, nhiều thread cùng thức dậy, nhưng chỉ thread đầu tiên lấy được dữ liệu.

Cả hai cùng dẫn tới một quy tắc: **luôn `wait` trong vòng lặp `while`** kiểm tra lại điều kiện.

```java
synchronized (lock) {
    while (!condition) {   // KHÔNG dùng if
        lock.wait();
    }
    // điều kiện chắc chắn đúng ở đây
}
```

## Ví dụ: hàng đợi có giới hạn tự viết

```java title="WaitNotifyDemo.java"
import java.util.ArrayDeque;
import java.util.Queue;

public class WaitNotifyDemo {
    static class BoundedBuffer<T> {
        private final Queue<T> items = new ArrayDeque<>();
        private final int capacity;

        BoundedBuffer(int capacity) { this.capacity = capacity; }

        public synchronized void put(T item) throws InterruptedException {
            while (items.size() == capacity) {
                wait();                    // đầy: nhả lock và chờ consumer lấy bớt
            }
            items.add(item);
            notifyAll();                   // báo cho consumer đang chờ
        }

        public synchronized T take() throws InterruptedException {
            while (items.isEmpty()) {
                wait();                    // rỗng: chờ producer
            }
            T item = items.poll();
            notifyAll();                   // báo cho producer đang chờ vì đầy
            return item;
        }
    }

    public static void main(String[] args) throws InterruptedException {
        BoundedBuffer<Integer> buffer = new BoundedBuffer<>(2);

        Thread producer = new Thread(() -> {
            try {
                for (int i = 1; i <= 5; i++) {
                    buffer.put(i);
                    System.out.println("đã đưa vào " + i);
                }
                buffer.put(-1);            // tín hiệu kết thúc (poison pill)
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        });

        Thread consumer = new Thread(() -> {
            try {
                int sum = 0;
                for (int x; (x = buffer.take()) != -1; ) {
                    sum += x;
                }
                System.out.println("tổng = " + sum);   // 15
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        });

        producer.start();
        consumer.start();
        producer.join();
        consumer.join();
    }
}
```

Dùng `notifyAll` thay vì `notify` ở đây vì producer và consumer **cùng chờ trên một object** với hai điều kiện khác nhau. `notify` có thể đánh thức nhầm một producer khác thay vì consumer, và chương trình bị treo.

:::tip[Áp dụng thực tế]
`wait`/`notify` là cơ chế cấp thấp, dễ sai. Trong code thực tế, dùng các công cụ trong `java.util.concurrent`: `BlockingQueue` cho producer-consumer, `CountDownLatch` để chờ nhiều việc xong, `Condition` của `ReentrantLock` khi cần nhiều điều kiện chờ riêng biệt (`notFull`, `notEmpty`). Học `wait`/`notify` để hiểu bản chất và trả lời phỏng vấn.
:::

## sleep() và wait()

| | `Thread.sleep(ms)` | `obj.wait()` |
|---|---|---|
| Thuộc class | `Thread` (static) | `Object` |
| Nhả lock | **Không** | **Có**, nhả lock của `obj` |
| Cần `synchronized` | Không | Có |
| Thức dậy khi | Hết thời gian | Được `notify`/`notifyAll`, hết thời gian (nếu có), bị interrupt, hoặc spurious wakeup |
| Dùng để | Tạm dừng | Chờ điều kiện do thread khác tạo ra |

## Hai lỗi nâng cao Jenkov đề cập

- **Slipped condition**: giữa lúc một thread **kiểm tra** điều kiện và lúc nó **hành động** dựa trên điều kiện đó, một thread khác đã kịp thay đổi điều kiện. Nguyên nhân thường là kiểm tra và hành động nằm trong **hai khối `synchronized` khác nhau**. Cách sửa: đặt cả hai vào một khối duy nhất. Đây chính là check-then-act ở bài Race condition.
- **Nested monitor lockout**: thread gọi `wait()` trên object B trong khi **vẫn giữ lock của object A** bên ngoài. `wait()` chỉ nhả lock B, không nhả A, nên thread khác cần A để vào `notify` sẽ không bao giờ vào được. Cả hai cùng chờ mãi. Khác deadlock ở chỗ hai thread không lấy lock theo thứ tự ngược nhau, nhưng kết quả giống nhau.

Ngoài ra, Jenkov khuyên **không `wait()` trên String literal hay object toàn cục**, vì code không liên quan có thể gọi `notify()` trên cùng object đó.

## Tự kiểm tra

<details>
<summary>Gọi wait() bên ngoài khối synchronized thì sao?</summary>

Ném `IllegalMonitorStateException` lúc chạy, vì thread hiện tại không giữ monitor của object đó.
</details>

<details>
<summary>Sau khi thread A gọi notify(), thread B đang wait có chạy ngay lập tức không?</summary>

Không. B được chuyển sang trạng thái chờ lấy lại lock. B chỉ chạy tiếp khi A ra khỏi khối `synchronized` và B giành được lock (có thể phải tranh với thread khác).
</details>

## Tóm tắt 30 giây

> `wait()` nhả lock và ngủ cho tới khi được `notify`, còn `notify()`/`notifyAll()` đánh thức một hoặc tất cả thread đang chờ trên cùng object. Phải gọi khi đang giữ lock của object đó, nếu không sẽ có `IllegalMonitorStateException`. Luôn `wait` trong vòng `while` kiểm tra lại điều kiện để tránh missed signal và spurious wakeup. `sleep` không nhả lock, `wait` thì có. Trong code thực tế, dùng `BlockingQueue`, `CountDownLatch` hoặc `Condition` thay vì tự viết.

## Nguồn tham khảo

- [Jenkov: Thread Signaling in Java](https://jenkov.com/tutorials/java-concurrency/thread-signaling.html)
- [Jenkov: Slipped Conditions](https://jenkov.com/tutorials/java-concurrency/slipped-conditions.html)
- [Jenkov: Nested Monitor Lockout](https://jenkov.com/tutorials/java-concurrency/nested-monitor-lockout.html)
