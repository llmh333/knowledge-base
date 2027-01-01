---
title: "synchronized và volatile"
sidebar_label: synchronized và volatile
description: synchronized trên method instance, method static và khối lệnh, đồng bộ trên object nào, reentrant, volatile đảm bảo gì và không đảm bảo gì, double-checked locking.
tags: [concurrency]
---

## Câu hỏi tự hỏi

- `synchronized` method instance và `synchronized` method static khóa trên object nào?
- `synchronized` và `volatile` khác nhau thế nào?
- Khi nào `volatile` là đủ?
- Viết singleton lazy thread-safe (double-checked locking). Tại sao cần `volatile`?

## synchronized: loại trừ lẫn nhau và visibility

Mỗi object trong Java có một **monitor lock** (còn gọi là intrinsic lock). `synchronized` đảm bảo hai điều:

1. **Loại trừ lẫn nhau** (mutual exclusion): tại một thời điểm, chỉ **một thread** được ở trong các khối `synchronized` **trên cùng một object**.
2. **Visibility**: khi vào khối, thread thấy mọi thứ mà thread trước đó đã ghi trước khi ra khỏi khối (quy tắc happens-before của monitor).

| Cách viết | Khóa trên |
|---|---|
| `synchronized void m()` | `this` (object hiện tại) |
| `static synchronized void m()` | `TenClass.class` (object Class, một cho cả class) |
| `synchronized (obj) { ... }` | `obj` |

```java title="SynchronizedDemo.java"
import java.util.ArrayList;
import java.util.List;

public class SynchronizedDemo {
    static class BankAccount {
        private final Object lock = new Object();  // lock riêng tư: bên ngoài không khóa được
        private long balance;

        BankAccount(long balance) { this.balance = balance; }

        boolean withdraw(long amount) {
            synchronized (lock) {                  // check-then-act phải nằm TRỌN trong một khối
                if (balance < amount) return false;
                balance -= amount;
                return true;
            }
        }

        long balance() {
            synchronized (lock) { return balance; } // đọc cũng phải đồng bộ để thấy giá trị mới nhất
        }
    }

    // Reentrant: thread đang giữ lock có thể vào lại khối khác cùng lock
    static synchronized void outer() { inner(); }
    static synchronized void inner() { System.out.println("vào được inner dù đang giữ lock của outer"); }

    public static void main(String[] args) throws InterruptedException {
        BankAccount account = new BankAccount(1_000);
        List<Thread> threads = new ArrayList<>();
        int[] success = new int[1];
        for (int i = 0; i < 20; i++) {
            Thread t = new Thread(() -> {
                if (account.withdraw(100)) {
                    synchronized (success) { success[0]++; }
                }
            });
            threads.add(t);
            t.start();
        }
        for (Thread t : threads) t.join();
        System.out.println("rút thành công " + success[0] + " lần, số dư " + account.balance()); // 10 lần, số dư 0

        outer();
    }
}
```

### Đồng bộ trên object nào?

- Ưu tiên một **object lock riêng tư, `final`** như `lock` ở trên. Nếu khóa trên `this`, code bên ngoài cũng có thể `synchronized (account)` và vô tình gây chờ hoặc deadlock.
- **Không** khóa trên `String` literal hay `Integer` nhỏ: chúng được dùng chung trong cả JVM (string pool, Integer cache), nên các phần code không liên quan có thể vô tình khóa cùng một object.
- Không khóa trên một field có thể bị gán lại: các thread khác nhau có thể đang khóa trên hai object khác nhau.

### Reentrant

Monitor lock là **reentrant**: thread đang giữ lock có thể vào lại một khối `synchronized` khác trên cùng object mà không tự chặn chính mình (như `outer()` gọi `inner()`). JVM đếm số lần vào và chỉ nhả lock khi số lần ra bằng số lần vào.

## volatile: chỉ visibility, không atomic

Biến `volatile` đảm bảo:
- **Visibility**: mọi lần đọc đều thấy lần ghi mới nhất (đọc thẳng từ bộ nhớ chính, không dùng bản cũ trong cache hoặc thanh ghi).
- **Happens-before**: mọi thứ được ghi trước lần ghi volatile đều hiển thị cho thread đọc biến volatile đó, và lệnh không bị đổi thứ tự qua ranh giới này.

Nhưng `volatile` **không** làm các thao tác gồm nhiều bước (`count++`, check-then-act) trở thành atomic.

### Khi nào volatile là đủ?

- **Chỉ một thread ghi**, các thread khác chỉ đọc. Ví dụ: cờ `running` để dừng vòng lặp, cấu hình được nạp lại.
- Giá trị ghi **không phụ thuộc** vào giá trị cũ (gán thẳng `x = 5` chứ không phải `x = x + 1`).
- Dùng để "xuất bản" một object immutable đã tạo xong cho các thread khác.

| | `synchronized` | `volatile` |
|---|---|---|
| Loại trừ lẫn nhau | Có | Không |
| Visibility | Có | Có |
| Atomic cho nhiều bước | Có | **Không** |
| Có thể làm thread phải chờ | Có | Không |
| Áp dụng cho | Method, khối lệnh | Field |

## Double-checked locking

```java
public class ConfigHolder {
    private static volatile ConfigHolder instance;   // BẮT BUỘC volatile

    public static ConfigHolder getInstance() {
        ConfigHolder local = instance;
        if (local == null) {                         // lần kiểm tra 1: không khóa, nhanh
            synchronized (ConfigHolder.class) {
                local = instance;
                if (local == null) {                 // lần kiểm tra 2: trong khóa, chắc chắn
                    instance = local = new ConfigHolder();
                }
            }
        }
        return local;
    }
}
```

**Tại sao cần `volatile`?** Lệnh `instance = new ConfigHolder()` gồm ba bước: cấp phát bộ nhớ, chạy constructor, gán tham chiếu vào `instance`. Nếu không có `volatile`, bước 2 và 3 có thể bị đổi thứ tự, và một thread khác thấy `instance != null` ở lần kiểm tra 1 rồi dùng một object **chưa khởi tạo xong**.

:::tip[Áp dụng thực tế]
Cách đơn giản và an toàn hơn để tạo singleton lazy là **holder class** (JVM đảm bảo việc khởi tạo class là thread-safe) hoặc `enum`:

```java
public class ConfigHolder {
    private static class Holder { static final ConfigHolder INSTANCE = new ConfigHolder(); }
    public static ConfigHolder getInstance() { return Holder.INSTANCE; }  // Holder chỉ được nạp khi gọi lần đầu
}
```

Trong ứng dụng Spring, bạn gần như không phải tự viết singleton: bean mặc định đã là singleton.
:::

## Tự kiểm tra

<details>
<summary>Thread A gọi một synchronized method instance, thread B gọi một static synchronized method của cùng class. B có phải chờ A không?</summary>

Không. Method instance khóa trên `this`, method static khóa trên object `Class`. Đó là hai lock khác nhau, nên hai thread chạy song song được.
</details>

<details>
<summary>Method get() không synchronized còn set() thì có. Như vậy có đủ không?</summary>

Không đủ. Thread gọi `get()` không lấy lock, nên không có happens-before với `set()`, và có thể đọc phải giá trị cũ. Hoặc đồng bộ cả hai, hoặc khai báo field là `volatile` (nếu chỉ cần visibility).
</details>

## Thực hành

### 1. Đoán kết quả

`Thread.holdsLock(x)` cho biết thread hiện tại có đang giữ khóa của `x` không.

```java title="WhichLock.java"
public class WhichLock {
    private final Object lock = new Object();

    synchronized void instance()      { report("instance"); }
    static synchronized void shared() { System.out.println("static: class=" + Thread.holdsLock(WhichLock.class)); }
    void block() {
        synchronized (lock) { report("block"); }
    }
    synchronized void nested() {
        synchronized (lock) { report("nested"); }
        report("sau nested");
    }
    void none() { report("none"); }

    private void report(String name) {
        System.out.println(name + ": this=" + Thread.holdsLock(this)
                + " lock=" + Thread.holdsLock(lock)
                + " class=" + Thread.holdsLock(WhichLock.class));
    }

    public static void main(String[] args) {
        WhichLock w = new WhichLock();
        w.instance();    // (1)
        shared();        // (2)
        w.block();       // (3)
        w.nested();      // (4)
        w.none();        // (5)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
instance: this=true lock=false class=false
static: class=true
block: this=false lock=true class=false
nested: this=true lock=true class=false
sau nested: this=true lock=false class=false
none: this=false lock=false class=false
```

- (1) Method instance khóa trên `this`. (2) Method `static` khóa trên object `Class`.
- (3) Khối `synchronized (lock)` chỉ khóa `lock`, không khóa `this`.
- Vì vậy `instance()`, `shared()` và `block()` **không chặn lẫn nhau**. Nếu cả ba cùng sửa một biến thì biến đó không được bảo vệ.
- (4) Ra khỏi khối trong thì khóa `lock` được nhả ngay, còn khóa `this` giữ tới hết method.
</details>

### 2. Sửa lỗi

Có `synchronized` mà vẫn mất lượt đếm.

```java title="MovingLock.java"
public class MovingLock {
    static Integer count = 0;

    static void work() {
        for (int i = 0; i < 100_000; i++) {
            synchronized (count) {
                count++;
            }
        }
    }

    public static void main(String[] args) throws InterruptedException {
        Thread[] threads = new Thread[4];
        for (int i = 0; i < threads.length; i++) {
            threads[i] = new Thread(MovingLock::work);
            threads[i].start();
        }
        for (Thread t : threads) t.join();
        System.out.println(count == 400_000 ? "Đủ 400000" : "Thiếu lượt đếm");
    }
}
```

<details>
<summary>Lời giải</summary>

`Integer` là immutable. `count++` tạo object mới và gán lại biến, nên mỗi thread khóa trên một object khác nhau. Khóa phải là một object **cố định**: `private static final`. Trình biên dịch cũng cảnh báo việc khóa trên `Integer`.

```java
static final Object lock = new Object();

synchronized (lock) {
```
</details>

### 3. Tự viết

Viết `Lazy<T>`: giá trị chỉ được tạo khi cần, và chỉ tạo **đúng một lần** dù nhiều thread cùng gọi. Sau khi có giá trị thì đọc không cần khóa.

```java title="LazyDemo.java"
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Supplier;

public class LazyDemo {
    static class Lazy<T> {
        private final Supplier<T> source;
        private T value;
        Lazy(Supplier<T> source) { this.source = source; }

        T get() {
            if (value == null) value = source.get();    // TODO: chưa an toàn
            return value;
        }
    }

    public static void main(String[] args) throws InterruptedException {
        AtomicInteger created = new AtomicInteger();
        Lazy<String> lazy = new Lazy<>(() -> {
            created.incrementAndGet();
            try {
                Thread.sleep(50);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
            return new String("kết nối");
        });
        check("chưa gọi thì chưa tạo", 0, created.get());

        String[] seen = new String[20];
        List<Thread> threads = new ArrayList<>();
        for (int i = 0; i < seen.length; i++) {
            int index = i;
            Thread t = new Thread(() -> seen[index] = lazy.get());
            threads.add(t);
            t.start();
        }
        for (Thread t : threads) t.join();
        boolean same = true;
        for (String s : seen) same &= s == seen[0];
        check("chỉ tạo một lần", 1, created.get());
        check("mọi thread nhận cùng một object", true, same);
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- Kiểm tra lần một không khóa, lấy khóa, kiểm tra lần hai.
- Field phải là `volatile`.
</details>

<details>
<summary>Lời giải</summary>

Lần kiểm tra thứ hai cần thiết vì nhiều thread có thể cùng qua được lần đầu, rồi xếp hàng ở khóa. Thiếu `volatile` thì thread khác có thể thấy một object chưa khởi tạo xong.

Hạn chế của bản này: nếu `source` trả về `null` thì sẽ bị gọi lại.

```java
private volatile T value;
Lazy(Supplier<T> source) { this.source = source; }

T get() {
    T result = value;
    if (result == null) {
        synchronized (this) {
            result = value;
            if (result == null) {
                result = source.get();
                value = result;
            }
        }
    }
    return result;
}
```
</details>

## Tóm tắt 30 giây

> `synchronized` đảm bảo loại trừ lẫn nhau và visibility. Method instance khóa trên `this`, method static khóa trên object `Class`, khối lệnh khóa trên object được chỉ định. Nên khóa trên một object lock riêng tư và `final`. Monitor lock là reentrant. `volatile` chỉ đảm bảo visibility và thứ tự, không làm `count++` thành atomic, và đủ dùng khi chỉ một thread ghi hoặc giá trị ghi không phụ thuộc giá trị cũ. Double-checked locking bắt buộc dùng `volatile` để tránh thấy object chưa khởi tạo xong.

## Nguồn tham khảo

- [Jenkov: Java Synchronized Blocks](https://jenkov.com/tutorials/java-concurrency/synchronized.html)
- [Jenkov: Java Volatile Keyword](https://jenkov.com/tutorials/java-concurrency/volatile.html)
