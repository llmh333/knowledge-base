---
title: "Deadlock và starvation"
sidebar_label: Deadlock và starvation
description: Deadlock là gì, bốn điều kiện Coffman, phòng tránh bằng thứ tự lấy lock và timeout, phát hiện bằng thread dump, deadlock trong database, starvation, livelock và fairness.
tags: [concurrency]
---

## Câu hỏi tự hỏi

- Deadlock là gì? Viết một đoạn code gây deadlock.
- Làm sao phòng tránh deadlock?
- Phát hiện deadlock trong ứng dụng đang chạy như thế nào?
- Starvation và livelock là gì?

## Deadlock là gì?

**Deadlock** xảy ra khi hai (hoặc nhiều) thread **chờ nhau mãi mãi**: mỗi thread đang giữ một lock mà thread kia cần.

```
Thread 1: giữ lock A, chờ lock B
Thread 2: giữ lock B, chờ lock A    → không ai nhường ai
```

Ví dụ thực tế: chuyển tiền. Thread 1 chuyển từ tài khoản X sang Y (khóa X rồi khóa Y), cùng lúc thread 2 chuyển từ Y sang X (khóa Y rồi khóa X).

### Bốn điều kiện cần (Coffman)

Deadlock chỉ xảy ra khi **cả bốn** điều kiện cùng đúng. Phá vỡ một điều kiện là hết deadlock:

1. **Loại trừ lẫn nhau**: tài nguyên chỉ một thread giữ được tại một thời điểm.
2. **Giữ và chờ**: thread giữ tài nguyên này trong lúc chờ tài nguyên khác.
3. **Không thể tước đoạt**: không ai lấy được lock từ tay thread đang giữ.
4. **Chờ vòng tròn**: T1 chờ T2, T2 chờ T1 (hoặc một vòng dài hơn).

## Phòng tránh deadlock

### 1. Lấy lock theo một thứ tự cố định (phá điều kiện 4)

Nếu mọi thread đều lấy lock **theo cùng một thứ tự**, không thể có vòng tròn. Với ví dụ chuyển tiền, luôn khóa tài khoản có **id nhỏ hơn** trước.

### 2. Lock có timeout (phá điều kiện 2)

Dùng `ReentrantLock.tryLock(timeout)`: không lấy được thì **nhả hết lock đang giữ**, chờ một khoảng ngẫu nhiên, rồi thử lại. `synchronized` không làm được điều này vì nó chờ vô hạn.

### 3. Giảm phạm vi khóa

Không gọi method bên ngoài (callback, method của object khác, gọi API) khi đang giữ lock, vì bạn không biết nó sẽ lấy thêm lock nào.

```java title="DeadlockDemo.java"
import java.lang.management.ManagementFactory;
import java.lang.management.ThreadMXBean;

public class DeadlockDemo {
    record Account(int id) {}

    // SAI: khóa theo thứ tự tham số truyền vào
    static void transferUnsafe(Account from, Account to) {
        synchronized (from) {
            sleep(50);                 // tăng khả năng hai thread xen vào nhau
            synchronized (to) { /* chuyển tiền */ }
        }
    }

    // ĐÚNG: luôn khóa tài khoản có id nhỏ hơn trước
    static void transferSafe(Account from, Account to) {
        Account first = from.id() < to.id() ? from : to;
        Account second = first == from ? to : from;
        synchronized (first) {
            sleep(50);
            synchronized (second) { /* chuyển tiền */ }
        }
    }

    public static void main(String[] args) throws InterruptedException {
        Account x = new Account(1), y = new Account(2);

        Thread s1 = new Thread(() -> transferSafe(x, y));
        Thread s2 = new Thread(() -> transferSafe(y, x));
        s1.start(); s2.start();
        s1.join(); s2.join();
        System.out.println("Bản an toàn: chạy xong");

        Thread u1 = new Thread(() -> transferUnsafe(x, y), "chuyen-X-sang-Y");
        Thread u2 = new Thread(() -> transferUnsafe(y, x), "chuyen-Y-sang-X");
        u1.setDaemon(true); u2.setDaemon(true);   // để JVM vẫn thoát được khi demo xong
        u1.start(); u2.start();
        Thread.sleep(500);

        // Phát hiện deadlock bằng code (jstack cũng làm được việc này từ bên ngoài)
        ThreadMXBean mx = ManagementFactory.getThreadMXBean();
        long[] ids = mx.findDeadlockedThreads();
        System.out.println("Số thread bị deadlock: " + (ids == null ? 0 : ids.length));  // 2
        if (ids != null) {
            for (var info : mx.getThreadInfo(ids)) {
                System.out.println(info.getThreadName() + " chờ lock đang bị " + info.getLockOwnerName() + " giữ");
            }
        }
    }

    static void sleep(long ms) {
        try { Thread.sleep(ms); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }
}
```

## Phát hiện deadlock khi ứng dụng đang chạy

Triệu chứng: ứng dụng (hoặc một phần chức năng) treo, CPU **thấp** (các thread đang chờ chứ không làm gì). Lấy **thread dump**:

```bash
jps                 # tìm PID của ứng dụng Java
jstack <PID>        # in thread dump; cuối dump có mục "Found one Java-level deadlock"
```

Thread dump cho biết thread nào đang ở trạng thái `BLOCKED`, chờ lock nào, và lock đó đang bị thread nào giữ. Có thể lấy thread dump bằng VisualVM, JConsole, hoặc endpoint `/actuator/threaddump` của Spring Boot.

## Deadlock trong database

Database cũng bị deadlock: transaction 1 khóa dòng A rồi muốn sửa dòng B, transaction 2 khóa dòng B rồi muốn sửa dòng A. Khác với JVM, database **tự phát hiện** deadlock và hủy (rollback) một transaction (MySQL báo lỗi "Deadlock found when trying to get lock"). Cách phòng tránh tương tự: cập nhật các dòng theo một thứ tự cố định (ví dụ theo id), giữ transaction ngắn, và có cơ chế thử lại.

## Starvation, livelock và fairness

- **Starvation** (chết đói): một thread **không bao giờ được chạy** vì luôn bị thread khác giành mất tài nguyên. Nguyên nhân thường gặp: thread ưu tiên cao chiếm hết CPU, `synchronized` không đảm bảo thứ tự nên có thread chờ mãi không vào được, `notify()` có thể không bao giờ đánh thức đúng thread đang chờ.
- **Livelock**: các thread **không bị chặn**, vẫn chạy, nhưng liên tục nhường nhau nên không ai làm được việc. Giống hai người gặp nhau ở hành lang, cùng tránh sang một bên, rồi lại cùng tránh sang bên kia. Hay gặp khi thử lại sau timeout với thời gian chờ cố định. Cách sửa: chờ một khoảng **ngẫu nhiên** trước khi thử lại.
- **Fairness** (công bằng): `new ReentrantLock(true)` cấp lock theo thứ tự đến (FIFO), tránh starvation, nhưng **chậm hơn** đáng kể so với lock không công bằng. Chỉ dùng khi thực sự cần.

## Tự kiểm tra

<details>
<summary>Một thread có tự deadlock với chính nó khi gọi synchronized lồng nhau trên cùng một object không?</summary>

Không, vì `synchronized` là reentrant: thread đang giữ lock có thể lấy lại chính lock đó. Nhưng nếu tự viết một lock **không** reentrant, thread đó sẽ tự chặn chính mình (reentrance lockout).
</details>

<details>
<summary>Ứng dụng bị treo, CPU 100%. Có khả năng là deadlock không?</summary>

Ít khả năng. Deadlock làm các thread nằm chờ, nên CPU thường thấp. CPU 100% hay do vòng lặp vô hạn, livelock, busy waiting, hoặc GC chạy liên tục vì thiếu bộ nhớ. Thread dump vẫn là công cụ đầu tiên để kiểm tra.
</details>

## Thực hành

### 1. Đoán kết quả

Kịch bản nào bị kẹt?

```java title="StuckPredict.java"
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

public class StuckPredict {
    static void hold(Object first, Object second, CountDownLatch both, boolean nested) {
        synchronized (first) {
            both.countDown();
            try {
                both.await(300, TimeUnit.MILLISECONDS);   // chờ thread kia cũng giữ khóa đầu tiên
            } catch (InterruptedException e) { return; }
            if (nested) synchronized (second) { return; }
        }
        synchronized (second) { }
    }

    static void scenario(String name, Object a1, Object a2, Object b1, Object b2, boolean nested)
            throws InterruptedException {
        CountDownLatch both = new CountDownLatch(2);
        Thread x = new Thread(() -> hold(a1, a2, both, nested));
        Thread y = new Thread(() -> hold(b1, b2, both, nested));
        for (Thread t : new Thread[]{x, y}) { t.setDaemon(true); t.start(); }
        x.join(900);
        y.join(900);
        System.out.println(name + ": " + (x.isAlive() || y.isAlive() ? "kẹt" : "chạy xong"));
    }

    public static void main(String[] args) throws InterruptedException {
        Object p = new Object(), q = new Object(), r = new Object();
        scenario("1. cùng thứ tự p-q, p-q", p, q, p, q, true);
        scenario("2. cùng một khóa lồng nhau r-r, r-r", r, r, r, r, true);
        scenario("3. ngược thứ tự, nhả khóa đầu trước khi lấy khóa sau", p, q, q, p, false);
        scenario("4. ngược thứ tự p-q, q-p", p, q, q, p, true);
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
1. cùng thứ tự p-q, p-q: chạy xong
2. cùng một khóa lồng nhau r-r, r-r: chạy xong
3. ngược thứ tự, nhả khóa đầu trước khi lấy khóa sau: chạy xong
4. ngược thứ tự p-q, q-p: kẹt
```

- (1) Người đến sau chờ ngay ở khóa đầu tiên, không giữ gì cả, nên không có vòng chờ.
- (2) `synchronized` là reentrant: thread đang giữ khóa vào lại được.
- (3) Không ai vừa giữ khóa vừa chờ khóa khác, nên thứ tự không còn quan trọng.
- (4) Mỗi thread giữ một khóa và chờ khóa của thread kia.
</details>

### 2. Sửa lỗi

Kho hàng và báo cáo thỉnh thoảng cùng đứng im. Sửa để không thể deadlock.

```java title="StockReport.java"
public class StockReport {
    static final Object stock = new Object();
    static final Object report = new Object();

    static void sell() {
        synchronized (stock) {
            pause();
            synchronized (report) { System.out.println("Bán xong"); }
        }
    }

    static void print() {
        synchronized (report) {
            pause();
            synchronized (stock) { System.out.println("In xong"); }
        }
    }

    static void pause() {
        try {
            Thread.sleep(300);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    public static void main(String[] args) throws InterruptedException {
        Thread a = new Thread(StockReport::sell), b = new Thread(StockReport::print);
        a.setDaemon(true);
        b.setDaemon(true);
        a.start();
        Thread.sleep(20);
        b.start();
        a.join(1000);
        b.join(1000);
        if (a.isAlive() || b.isAlive()) System.out.println("Bị deadlock!");
    }
}
```

<details>
<summary>Lời giải</summary>

Hai method lấy cùng hai khóa nhưng ngược thứ tự. Quy ước một thứ tự duy nhất cho cả chương trình thì không thể tạo thành vòng chờ. Ghi quy ước đó thành comment ngay chỗ khai báo các khóa.

```java
synchronized (stock) {          // cùng thứ tự với sell(): stock trước, report sau
    pause();
    synchronized (report) { System.out.println("In xong"); }
}
```
</details>

### 3. Tự viết

Viết `transfer` bằng `tryLock`: không lấy được đủ hai khóa thì nhả ra và thử lại, sau `timeoutMs` thì trả về `false`. Không được deadlock dù hai bên chuyển ngược chiều nhau.

```java title="TryLockTransfer.java"
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.locks.ReentrantLock;

public class TryLockTransfer {
    static class Account {
        final ReentrantLock lock = new ReentrantLock();
        long balance;
        Account(long balance) { this.balance = balance; }
    }

    /** Trả về false nếu không đủ tiền hoặc hết thời gian chờ. */
    static boolean transfer(Account from, Account to, long amount, long timeoutMs) throws InterruptedException {
        return false;    // TODO
    }

    public static void main(String[] args) throws InterruptedException {
        Account a = new Account(1000), b = new Account(1000);
        check("chuyển thành công", true, transfer(a, b, 300, 1000));
        check("số dư", "700 1300", a.balance + " " + b.balance);
        check("không đủ tiền", false, transfer(a, b, 5000, 1000));

        AtomicInteger ok = new AtomicInteger();
        Thread[] threads = new Thread[4];
        for (int i = 0; i < threads.length; i++) {
            boolean forward = i % 2 == 0;
            threads[i] = new Thread(() -> {
                try {
                    for (int k = 0; k < 50; k++) {
                        if (forward ? transfer(a, b, 1, 5000) : transfer(b, a, 1, 5000)) ok.incrementAndGet();
                    }
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
            });
            threads[i].start();
        }
        for (Thread t : threads) t.join();
        check("200 lượt chuyển ngược chiều đều xong", 200, ok.get());
        check("tổng tiền không đổi", 2000L, a.balance + b.balance);

        Account busy = new Account(0);
        Thread holder = new Thread(busy.lock::lock);     // giữ khóa rồi kết thúc, không bao giờ nhả
        holder.start();
        holder.join();
        check("hết thời gian chờ", false, transfer(a, busy, 1, 100));
        check("hết giờ thì không mất tiền", 2000L, a.balance + b.balance);
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- Mỗi `tryLock` thành công phải đi với một `unlock` trong `finally`.
- Thử lại sau một khoảng nghỉ **ngẫu nhiên**, để hai thread không cứ nhường nhau mãi.
</details>

<details>
<summary>Lời giải</summary>

Deadlock cần điều kiện "giữ khóa và chờ vô hạn". `tryLock` phá điều kiện đó. Nếu nghỉ một khoảng cố định, hai thread có thể cùng thử, cùng thất bại, lặp mãi: đó là livelock.

```java
long deadline = System.nanoTime() + timeoutMs * 1_000_000;
while (System.nanoTime() < deadline) {
    if (from.lock.tryLock()) {
        try {
            if (to.lock.tryLock()) {
                try {
                    if (from.balance < amount) return false;
                    from.balance -= amount;
                    to.balance += amount;
                    return true;
                } finally {
                    to.lock.unlock();
                }
            }
        } finally {
            from.lock.unlock();
        }
    }
    Thread.sleep(0, ThreadLocalRandom.current().nextInt(1_000, 100_000));   // tránh livelock
}
return false;
```
</details>

## Tóm tắt 30 giây

> Deadlock là khi các thread giữ lock của nhau và chờ nhau mãi mãi. Cần đủ bốn điều kiện: loại trừ lẫn nhau, giữ và chờ, không thể tước đoạt, chờ vòng tròn. Phòng tránh bằng cách lấy lock theo thứ tự cố định, dùng `tryLock` có timeout, và không gọi code bên ngoài khi đang giữ lock. Phát hiện bằng thread dump (`jstack`). Database tự phát hiện deadlock và rollback một transaction. Starvation là thread không bao giờ được chạy, livelock là các thread vẫn chạy nhưng nhường nhau mãi.

## Nguồn tham khảo

- [Jenkov: Deadlock](https://jenkov.com/tutorials/java-concurrency/deadlock.html)
- [Jenkov: Deadlock Prevention](https://jenkov.com/tutorials/java-concurrency/deadlock-prevention.html)
- [Jenkov: Starvation and Fairness](https://jenkov.com/tutorials/java-concurrency/starvation-and-fairness.html)
