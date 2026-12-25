---
title: "Lock và ReadWriteLock"
sidebar_label: Lock và ReadWriteLock
description: ReentrantLock khác synchronized thế nào, tryLock, lockInterruptibly, fairness, Condition, unlock trong finally, ReadWriteLock, StampedLock.
tags: [concurrency, interview]
---

## Câu hỏi phỏng vấn thường gặp

- `ReentrantLock` khác `synchronized` thế nào? Khi nào dùng cái nào?
- Tại sao phải gọi `unlock()` trong `finally`?
- `ReadWriteLock` dùng khi nào?

## Lock: phiên bản linh hoạt hơn của synchronized

Interface `java.util.concurrent.locks.Lock` (cài đặt chính là `ReentrantLock`) làm cùng việc như `synchronized`: loại trừ lẫn nhau, visibility, reentrant. Nhưng nó có thêm nhiều khả năng:

| | `synchronized` | `ReentrantLock` |
|---|---|---|
| Lấy và nhả lock | Tự động khi vào và ra khối | Gọi `lock()` và `unlock()` thủ công |
| Nhả lock khi có exception | Tự động | **Phải tự làm trong `finally`** |
| Thử lấy lock, không được thì thôi | Không | `tryLock()` |
| Chờ có thời hạn | Không | `tryLock(timeout, unit)` |
| Chờ mà vẫn có thể bị interrupt | Không | `lockInterruptibly()` |
| Công bằng (FIFO) | Không | `new ReentrantLock(true)` |
| Nhiều điều kiện chờ | Chỉ một (`wait`/`notify`) | Nhiều `Condition` |
| Lấy lock ở method này, nhả ở method khác | Không | Có |

**Nên dùng cái nào?** Mặc định dùng `synchronized`: ngắn gọn, không quên nhả lock được. Dùng `ReentrantLock` khi cần các khả năng bên phải: timeout để phòng deadlock, nhiều điều kiện chờ, công bằng, hoặc lock có thể bị interrupt.

## Cách dùng đúng

```java
lock.lock();             // đặt NGOÀI khối try
try {
    // critical section
} finally {
    lock.unlock();       // luôn nhả lock, kể cả khi có exception
}
```

Nếu quên `finally` mà code bên trong ném exception, lock **không bao giờ được nhả**, và mọi thread khác cần lock này sẽ chờ mãi. `lock()` đặt ngoài `try`, vì nếu `lock()` thất bại, `finally` sẽ gọi `unlock()` trên một lock không được giữ và ném `IllegalMonitorStateException`.

```java title="LockDemo.java"
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.locks.Condition;
import java.util.concurrent.locks.ReadWriteLock;
import java.util.concurrent.locks.ReentrantLock;
import java.util.concurrent.locks.ReentrantReadWriteLock;

public class LockDemo {
    // 1. tryLock có timeout: không chờ vô hạn
    static final ReentrantLock printerLock = new ReentrantLock();

    static void print(String doc) throws InterruptedException {
        if (printerLock.tryLock(100, TimeUnit.MILLISECONDS)) {
            try {
                System.out.println(Thread.currentThread().getName() + " in " + doc);
                Thread.sleep(300);
            } finally {
                printerLock.unlock();
            }
        } else {
            System.out.println(Thread.currentThread().getName() + " bỏ qua: máy in bận");
        }
    }

    // 2. Hai Condition riêng biệt: producer chỉ đánh thức consumer và ngược lại
    static class BoundedBuffer {
        private final Deque<Integer> items = new ArrayDeque<>();
        private final ReentrantLock lock = new ReentrantLock();
        private final Condition notFull = lock.newCondition();
        private final Condition notEmpty = lock.newCondition();

        void put(int x) throws InterruptedException {
            lock.lock();
            try {
                while (items.size() == 2) notFull.await();
                items.add(x);
                notEmpty.signal();       // chỉ đánh thức người đang chờ "không rỗng"
            } finally {
                lock.unlock();
            }
        }

        int take() throws InterruptedException {
            lock.lock();
            try {
                while (items.isEmpty()) notEmpty.await();
                int x = items.poll();
                notFull.signal();
                return x;
            } finally {
                lock.unlock();
            }
        }
    }

    // 3. ReadWriteLock: nhiều thread đọc cùng lúc, ghi thì độc quyền
    static class Cache {
        private final Map<String, String> map = new HashMap<>();
        private final ReadWriteLock rw = new ReentrantReadWriteLock();

        String get(String key) {
            rw.readLock().lock();
            try { return map.get(key); } finally { rw.readLock().unlock(); }
        }

        void put(String key, String value) {
            rw.writeLock().lock();
            try { map.put(key, value); } finally { rw.writeLock().unlock(); }
        }
    }

    public static void main(String[] args) throws InterruptedException {
        Thread a = new Thread(() -> { try { print("báo cáo"); } catch (InterruptedException ignored) { } }, "A");
        Thread b = new Thread(() -> { try { print("hóa đơn"); } catch (InterruptedException ignored) { } }, "B");
        a.start(); Thread.sleep(20); b.start();
        a.join(); b.join();

        BoundedBuffer buffer = new BoundedBuffer();
        Thread producer = new Thread(() -> {
            try { for (int i = 1; i <= 5; i++) buffer.put(i); } catch (InterruptedException ignored) { }
        });
        producer.start();
        int sum = 0;
        for (int i = 0; i < 5; i++) sum += buffer.take();
        producer.join();
        System.out.println("tổng = " + sum);   // 15

        Cache cache = new Cache();
        cache.put("lang", "Java");
        System.out.println(cache.get("lang"));
    }
}
```

## ReadWriteLock

Khi dữ liệu được **đọc rất nhiều nhưng ít khi ghi** (cache, cấu hình), khóa độc quyền cho cả việc đọc là lãng phí: nhiều thread đọc cùng lúc không hề gây hại. `ReadWriteLock` có hai lock:

| Đang có | Thread khác muốn đọc | Thread khác muốn ghi |
|---|---|---|
| Không ai giữ lock | Được | Được |
| Có thread đang **đọc** | **Được** (đọc chung) | Phải chờ |
| Có thread đang **ghi** | Phải chờ | Phải chờ |

Lưu ý về reentrance:
- Thread đang giữ **write lock** có thể lấy thêm **read lock** (hạ cấp, downgrade).
- Thread đang giữ **read lock** **không thể** nâng lên write lock. Nếu thử, nó sẽ tự chặn chính mình mãi mãi, vì write lock phải chờ mọi read lock được nhả, kể cả read lock của chính nó.

## StampedLock (Java 8)

`StampedLock` thêm chế độ **đọc lạc quan** (optimistic read): đọc mà **không khóa**, rồi kiểm tra xem có ai ghi trong lúc đó không. Nếu có thì đọc lại với read lock thật. Nhanh hơn `ReadWriteLock` khi rất ít ghi, nhưng **không reentrant** và khó dùng đúng hơn. Ít khi cần trong ứng dụng thông thường.

:::caution[Bẫy phỏng vấn]
- Quên `unlock()` trong `finally` là lỗi phổ biến nhất khi dùng `Lock`.
- `ReentrantLock` reentrant, nên một thread gọi `lock()` hai lần thì phải `unlock()` **hai lần**.
- `ReadWriteLock` không phải lúc nào cũng nhanh hơn: nó tốn thêm chi phí quản lý. Chỉ có lợi khi đọc **nhiều hơn hẳn** ghi và mỗi lần đọc mất một khoảng thời gian đáng kể. Với map dùng chung, `ConcurrentHashMap` thường là lựa chọn tốt hơn cả.
:::

## Tự kiểm tra

<details>
<summary>Tại sao Condition tốt hơn wait/notifyAll trong ví dụ bounded buffer?</summary>

Với `wait`/`notifyAll`, producer và consumer cùng chờ trên một object, nên mỗi lần `notifyAll` sẽ đánh thức **tất cả**, kể cả những thread không cần thức dậy. Với hai `Condition` riêng (`notFull`, `notEmpty`), có thể `signal()` đúng loại thread cần đánh thức.
</details>

<details>
<summary>Thread đang chờ ở synchronized có bị interrupt được không?</summary>

Không. Thread đang ở trạng thái `BLOCKED` chờ vào khối `synchronized` không phản ứng với interrupt. Nếu cần hủy việc chờ lock, dùng `lockInterruptibly()` hoặc `tryLock(timeout)` của `ReentrantLock`.
</details>

## Tóm tắt 30 giây

> `ReentrantLock` làm cùng việc với `synchronized` nhưng linh hoạt hơn: `tryLock` có hoặc không có timeout, `lockInterruptibly`, chế độ công bằng, và nhiều `Condition`. Đổi lại phải tự `unlock()` trong `finally`. Mặc định dùng `synchronized`, chỉ chuyển sang `Lock` khi cần các khả năng đó. `ReadWriteLock` cho nhiều thread đọc cùng lúc và ghi độc quyền, hợp với dữ liệu đọc nhiều ghi ít, và không nâng được từ read lock lên write lock.

## Nguồn tham khảo

- [Jenkov: Locks in Java](https://jenkov.com/tutorials/java-concurrency/locks.html)
- [Jenkov: Read / Write Locks in Java](https://jenkov.com/tutorials/java-concurrency/read-write-locks.html)
- [Jenkov: Reentrance Lockout](https://jenkov.com/tutorials/java-concurrency/reentrance-lockout.html)
- [Jenkov: Java Lock](https://jenkov.com/tutorials/java-util-concurrent/lock.html)
- [Jenkov: ReadWriteLock](https://jenkov.com/tutorials/java-util-concurrent/readwritelock.html)
