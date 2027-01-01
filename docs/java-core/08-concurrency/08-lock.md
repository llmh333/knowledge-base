---
title: "Lock và ReadWriteLock"
sidebar_label: Lock và ReadWriteLock
description: ReentrantLock khác synchronized thế nào, tryLock, lockInterruptibly, fairness, Condition, unlock trong finally, ReadWriteLock.
tags: [concurrency]
---

## Câu hỏi tự hỏi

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

:::caution[Bẫy thường gặp]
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

## Thực hành

### 1. Đoán kết quả



```java title="LockPredict.java"
import java.util.concurrent.locks.ReentrantLock;
import java.util.concurrent.locks.ReentrantReadWriteLock;

public class LockPredict {
    static boolean result;

    static boolean otherThread(java.util.function.BooleanSupplier s) throws InterruptedException {
        Thread t = new Thread(() -> result = s.getAsBoolean());
        t.start();
        t.join();
        return result;
    }

    public static void main(String[] args) throws InterruptedException {
        ReentrantLock lock = new ReentrantLock();
        lock.lock();
        System.out.println(lock.tryLock() + " " + lock.getHoldCount());        // (1)
        lock.unlock();
        System.out.println(lock.isLocked() + " " + otherThread(lock::tryLock)); // (2)
        lock.unlock();
        System.out.println(lock.isLocked());                                   // (3)
        try {
            lock.unlock();
        } catch (IllegalMonitorStateException e) {
            System.out.println("không giữ khóa mà unlock");                     // (4)
        }

        ReentrantReadWriteLock rw = new ReentrantReadWriteLock();
        rw.readLock().lock();
        System.out.println(otherThread(() -> rw.readLock().tryLock()));        // (5)
        System.out.println(rw.writeLock().tryLock());                          // (6)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
true 2
true false
false
không giữ khóa mà unlock
true
false
```

- (1) Khóa reentrant: thread đang giữ lấy lại được, số lần giữ tăng lên 2.
- (2) Nhả một lần thì vẫn còn giữ, nên thread khác không lấy được. (3) Nhả đủ hai lần mới mở.
- (5) Nhiều thread cùng giữ read lock được.
- (6) Đang giữ read lock thì **không nâng lên** write lock được, kể cả cùng một thread. Dùng `lock()` thay vì `tryLock()` ở đây sẽ tự deadlock.
</details>

### 2. Sửa lỗi

Một đơn hàng lỗi làm mọi đơn sau đó bị treo.

```java title="ForgottenUnlock.java"
import java.util.concurrent.TimeUnit;
import java.util.concurrent.locks.ReentrantLock;

public class ForgottenUnlock {
    static final ReentrantLock lock = new ReentrantLock();

    static void process(String order) throws InterruptedException {
        if (!lock.tryLock(200, TimeUnit.MILLISECONDS)) {
            System.out.println(order + ": không lấy được khóa");
            return;
        }
        if (order.isEmpty()) throw new IllegalArgumentException("đơn rỗng");
        System.out.println(order + ": xong");
        lock.unlock();
    }

    public static void main(String[] args) throws InterruptedException {
        for (String order : new String[]{"DH1", "", "DH3"}) {
            Thread t = new Thread(() -> {
                try {
                    process(order);
                } catch (Exception e) {
                    System.out.println("Lỗi: " + e.getMessage());
                }
            });
            t.start();
            t.join();
        }
    }
}
```

<details>
<summary>Lời giải</summary>

Exception làm chương trình nhảy qua dòng `unlock()`. Thread đó kết thúc nhưng khóa vẫn bị giữ mãi, khác với `synchronized` tự nhả khóa. Mẫu bắt buộc: `lock()`, rồi ngay sau đó là `try`, và `unlock()` trong `finally`.

```java
try {
    if (order.isEmpty()) throw new IllegalArgumentException("đơn rỗng");
    System.out.println(order + ": xong");
} finally {
    lock.unlock();
}
```
</details>

### 3. Tự viết

Viết `getOrLoad` cho cache đọc nhiều ghi ít: có sẵn thì chỉ cần read lock, chưa có thì nạp **đúng một lần** dù nhiều thread cùng hỏi.

```java title="ReadMostlyCache.java"
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.locks.ReadWriteLock;
import java.util.concurrent.locks.ReentrantReadWriteLock;
import java.util.function.Function;

public class ReadMostlyCache {
    private final Map<String, String> map = new HashMap<>();
    private final ReadWriteLock rw = new ReentrantReadWriteLock();

    String getOrLoad(String key, Function<String, String> loader) {
        return loader.apply(key);    // TODO
    }

    public static void main(String[] args) throws InterruptedException {
        ReadMostlyCache cache = new ReadMostlyCache();
        AtomicInteger loads = new AtomicInteger();
        Function<String, String> slowLoader = k -> {
            loads.incrementAndGet();
            try {
                Thread.sleep(30);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
            return k.toUpperCase();
        };
        check("nạp lần đầu", "A", cache.getOrLoad("a", slowLoader));
        check("lần sau lấy từ cache", "A", cache.getOrLoad("a", slowLoader));
        check("chỉ nạp một lần", 1, loads.get());

        loads.set(0);
        List<Thread> threads = new ArrayList<>();
        for (int i = 0; i < 20; i++) {
            Thread t = new Thread(() -> cache.getOrLoad("b", slowLoader));
            threads.add(t);
            t.start();
        }
        for (Thread t : threads) t.join();
        check("20 thread cùng hỏi, vẫn nạp một lần", 1, loads.get());
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- Không nâng được read lock thành write lock: phải nhả ra rồi mới lấy.
- Giữa lúc nhả và lúc lấy, thread khác có thể chen vào, nên kiểm tra lại.
</details>

<details>
<summary>Lời giải</summary>

Đây là double-checked locking với `ReadWriteLock`. Nhược điểm: trong lúc nạp, mọi người đọc đều phải chờ, kể cả đọc key khác. `ConcurrentHashMap.computeIfAbsent` chỉ khóa phần chứa key đó.

```java
rw.readLock().lock();
try {
    String found = map.get(key);
    if (found != null) return found;
} finally {
    rw.readLock().unlock();          // phải nhả trước khi lấy write lock
}
rw.writeLock().lock();
try {
    String found = map.get(key);     // thread khác có thể vừa nạp xong
    if (found == null) {
        found = loader.apply(key);
        map.put(key, found);
    }
    return found;
} finally {
    rw.writeLock().unlock();
}
```
</details>

## Tóm tắt 30 giây

> `ReentrantLock` làm cùng việc với `synchronized` nhưng linh hoạt hơn: `tryLock` có hoặc không có timeout, `lockInterruptibly`, chế độ công bằng, và nhiều `Condition`. Đổi lại phải tự `unlock()` trong `finally`. Mặc định dùng `synchronized`, chỉ chuyển sang `Lock` khi cần các khả năng đó. `ReadWriteLock` cho nhiều thread đọc cùng lúc và ghi độc quyền, hợp với dữ liệu đọc nhiều ghi ít, và không nâng được từ read lock lên write lock.

## Nguồn tham khảo

- [Jenkov: Locks in Java](https://jenkov.com/tutorials/java-concurrency/locks.html)
- [Jenkov: Read / Write Locks in Java](https://jenkov.com/tutorials/java-concurrency/read-write-locks.html)
- [Jenkov: Reentrance Lockout](https://jenkov.com/tutorials/java-concurrency/reentrance-lockout.html)
- [Jenkov: Java Lock](https://jenkov.com/tutorials/java-util-concurrent/lock.html)
- [Jenkov: ReadWriteLock](https://jenkov.com/tutorials/java-util-concurrent/readwritelock.html)
