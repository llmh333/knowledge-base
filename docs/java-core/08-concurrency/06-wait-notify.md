---
title: "Thread signaling: wait() và notify()"
sidebar_label: wait và notify
description: Báo hiệu giữa các thread bằng wait, notify, notifyAll, vì sao phải gọi trong synchronized, missed signal, spurious wakeup và vòng lặp while.
tags: [concurrency]
---

## Câu hỏi tự hỏi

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
`wait`/`notify` là cơ chế cấp thấp, dễ sai. Trong code thực tế, dùng các công cụ trong `java.util.concurrent`: `BlockingQueue` cho producer-consumer, `CountDownLatch` để chờ nhiều việc xong, `Condition` của `ReentrantLock` khi cần nhiều điều kiện chờ riêng biệt (`notFull`, `notEmpty`). Học `wait`/`notify` để hiểu bản chất của việc phối hợp giữa các thread.
:::

## sleep() và wait()

| | `Thread.sleep(ms)` | `obj.wait()` |
|---|---|---|
| Thuộc class | `Thread` (static) | `Object` |
| Nhả lock | **Không** | **Có**, nhả lock của `obj` |
| Cần `synchronized` | Không | Có |
| Thức dậy khi | Hết thời gian | Được `notify`/`notifyAll`, hết thời gian (nếu có), bị interrupt, hoặc spurious wakeup |
| Dùng để | Tạm dừng | Chờ điều kiện do thread khác tạo ra |

## Tự kiểm tra

<details>
<summary>Gọi wait() bên ngoài khối synchronized thì sao?</summary>

Ném `IllegalMonitorStateException` lúc chạy, vì thread hiện tại không giữ monitor của object đó.
</details>

<details>
<summary>Sau khi thread A gọi notify(), thread B đang wait có chạy ngay lập tức không?</summary>

Không. B được chuyển sang trạng thái chờ lấy lại lock. B chỉ chạy tiếp khi A ra khỏi khối `synchronized` và B giành được lock (có thể phải tranh với thread khác).
</details>

## Thực hành

### 1. Đoán kết quả

Thread `t` ở trạng thái nào tại mỗi dòng in? Các lệnh `sleep` chỉ để chờ thread kia đi tới đúng chỗ.

```java title="StatePredict.java"
import java.util.concurrent.CountDownLatch;

public class StatePredict {
    static final Object lock = new Object();
    static final CountDownLatch holding = new CountDownLatch(1);

    public static void main(String[] args) throws InterruptedException {
        Thread t = new Thread(() -> {
            synchronized (lock) {
                holding.countDown();            // báo cho main: đã giữ khóa
                try {
                    Thread.sleep(1000);
                    lock.wait();
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
            }
        });
        System.out.println("1. " + t.getState());
        t.start();
        holding.await();                        // chờ t giữ được khóa
        Thread.sleep(300);
        System.out.println("2. " + t.getState());
        synchronized (lock) {
            System.out.println("3. " + t.getState());
            lock.notify();
            Thread.sleep(300);
            System.out.println("4. " + t.getState());
        }
        t.join();
        System.out.println("5. " + t.getState());
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
1. NEW
2. TIMED_WAITING
3. WAITING
4. BLOCKED
5. TERMINATED
```

- (2) Đang `sleep`, và **vẫn giữ khóa**. Vì vậy `main` phải chờ mới vào được `synchronized`.
- (3) `main` vào được khối này nghĩa là `t` đã gọi `wait()` và nhả khóa.
- (4) Đã được `notify` nhưng `main` còn giữ khóa. `t` phải chờ lấy lại khóa, nên là `BLOCKED`.
- (5) `t` chỉ chạy tiếp sau khi `main` ra khỏi `synchronized`.
</details>

### 2. Sửa lỗi

Chỉ có một món hàng nhưng hai người cùng nhận, và một người nhận được `null`.

```java title="SpuriousTake.java"
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Queue;

public class SpuriousTake {
    static final Queue<String> queue = new ArrayDeque<>();
    static final List<String> received = Collections.synchronizedList(new ArrayList<>());

    static void consume() {
        synchronized (queue) {
            try {
                if (queue.isEmpty()) queue.wait();
                received.add(String.valueOf(queue.poll()));
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        }
    }

    public static void main(String[] args) throws InterruptedException {
        for (int i = 0; i < 2; i++) {
            Thread t = new Thread(SpuriousTake::consume);
            t.setDaemon(true);
            t.start();
        }
        Thread.sleep(500);              // cả hai đang chờ
        synchronized (queue) {
            queue.add("hàng A");
            queue.notifyAll();
        }
        Thread.sleep(500);
        System.out.println("Đã nhận: " + received + " (mong đợi [hàng A])");
    }
}
```

<details>
<summary>Lời giải</summary>

`notifyAll` đánh thức cả hai. Người thứ nhất lấy món hàng, người thứ hai thức dậy khi hàng đợi đã rỗng nhưng không kiểm tra lại. `while` buộc mỗi thread kiểm tra lại điều kiện sau khi thức dậy.

```java
while (queue.isEmpty()) queue.wait();
```
</details>

### 3. Tự viết

Hai thread in xen kẽ: một thread chỉ thêm số lẻ, một thread chỉ thêm số chẵn, kết quả phải là 1, 2, 3, ..., n.

```java title="OddEven.java"
import java.util.ArrayList;
import java.util.List;

public class OddEven {
    private final int max;
    private final List<Integer> out = new ArrayList<>();
    private int next = 1;

    OddEven(int max) { this.max = max; }

    /** Chạy trên thread riêng. parity = 1 cho số lẻ, 0 cho số chẵn. */
    synchronized void produce(int parity) throws InterruptedException {
        // TODO: chờ tới lượt, thêm next vào out, tăng next, báo cho thread kia
    }

    static List<Integer> run(int max) throws InterruptedException {
        OddEven o = new OddEven(max);
        Thread odd = worker(o, 1), even = worker(o, 0);
        even.start();                   // cố ý cho thread số chẵn chạy trước
        odd.start();
        odd.join(3000);
        even.join(3000);
        if (odd.isAlive() || even.isAlive()) return List.of(-1);    // bị treo
        return o.out;
    }

    private static Thread worker(OddEven o, int parity) {
        Thread t = new Thread(() -> {
            try {
                o.produce(parity);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        });
        t.setDaemon(true);
        return t;
    }

    public static void main(String[] args) throws InterruptedException {
        check("tới 5", List.of(1, 2, 3, 4, 5), run(5));
        check("tới 2", List.of(1, 2), run(2));
        List<Integer> big = run(2000);
        boolean ordered = big.size() == 2000;
        for (int i = 0; i < big.size(); i++) ordered &= big.get(i) == i + 1;
        check("2000 số đúng thứ tự", true, ordered);
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- Điều kiện chờ: chưa xong **và** chưa tới lượt mình.
- Sau khi thức dậy, kiểm tra xem đã xong chưa trước khi thêm số.
</details>

<details>
<summary>Lời giải</summary>

Nếu điều kiện chờ thiếu `next <= max`, thread còn lại sẽ chờ mãi sau số cuối cùng. Chương trình bị treo thay vì báo lỗi, đây là kiểu lỗi khó tìm nhất với `wait/notify`.

```java
while (true) {
    while (next <= max && next % 2 != parity) wait();
    if (next > max) return;
    out.add(next++);
    notifyAll();
}
```
</details>

## Tóm tắt 30 giây

> `wait()` nhả lock và ngủ cho tới khi được `notify`, còn `notify()`/`notifyAll()` đánh thức một hoặc tất cả thread đang chờ trên cùng object. Phải gọi khi đang giữ lock của object đó, nếu không sẽ có `IllegalMonitorStateException`. Luôn `wait` trong vòng `while` kiểm tra lại điều kiện để tránh missed signal và spurious wakeup. `sleep` không nhả lock, `wait` thì có. Trong code thực tế, dùng `BlockingQueue`, `CountDownLatch` hoặc `Condition` thay vì tự viết.

## Nguồn tham khảo

- [Jenkov: Thread Signaling in Java](https://jenkov.com/tutorials/java-concurrency/thread-signaling.html)
- [Jenkov: Slipped Conditions](https://jenkov.com/tutorials/java-concurrency/slipped-conditions.html)
- [Jenkov: Nested Monitor Lockout](https://jenkov.com/tutorials/java-concurrency/nested-monitor-lockout.html)
