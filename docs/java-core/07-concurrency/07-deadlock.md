---
title: "Deadlock và starvation"
sidebar_label: Deadlock và starvation
description: Deadlock là gì, bốn điều kiện Coffman, phòng tránh bằng thứ tự lấy lock và timeout, phát hiện bằng thread dump, deadlock trong database, starvation, livelock và fairness.
tags: [concurrency, interview]
---

## Câu hỏi phỏng vấn thường gặp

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

- **Starvation** (chết đói): một thread **không bao giờ được chạy** vì luôn bị thread khác giành mất tài nguyên. Nguyên nhân Jenkov nêu: thread ưu tiên cao chiếm hết CPU, `synchronized` không đảm bảo thứ tự nên có thread chờ mãi không vào được, `notify()` có thể không bao giờ đánh thức đúng thread đang chờ.
- **Livelock**: các thread **không bị chặn**, vẫn chạy, nhưng liên tục nhường nhau nên không ai làm được việc. Giống hai người gặp nhau ở hành lang, cùng tránh sang một bên, rồi lại cùng tránh sang bên kia. Hay gặp khi thử lại sau timeout với thời gian chờ cố định. Cách sửa: chờ một khoảng **ngẫu nhiên** trước khi thử lại.
- **Fairness** (công bằng): `new ReentrantLock(true)` cấp lock theo thứ tự đến (FIFO), tránh starvation, nhưng **chậm hơn** đáng kể so với lock không công bằng. Chỉ dùng khi thực sự cần.

## Tự kiểm tra

<details>
<summary>Một thread có tự deadlock với chính nó khi gọi synchronized lồng nhau trên cùng một object không?</summary>

Không, vì `synchronized` là reentrant: thread đang giữ lock có thể lấy lại chính lock đó. Nhưng nếu tự viết một lock **không** reentrant, thread đó sẽ tự chặn chính mình (Jenkov gọi là reentrance lockout).
</details>

<details>
<summary>Ứng dụng bị treo, CPU 100%. Có khả năng là deadlock không?</summary>

Ít khả năng. Deadlock làm các thread nằm chờ, nên CPU thường thấp. CPU 100% hay do vòng lặp vô hạn, livelock, busy waiting, hoặc GC chạy liên tục vì thiếu bộ nhớ. Thread dump vẫn là công cụ đầu tiên để kiểm tra.
</details>

## Tóm tắt 30 giây

> Deadlock là khi các thread giữ lock của nhau và chờ nhau mãi mãi. Cần đủ bốn điều kiện: loại trừ lẫn nhau, giữ và chờ, không thể tước đoạt, chờ vòng tròn. Phòng tránh bằng cách lấy lock theo thứ tự cố định, dùng `tryLock` có timeout, và không gọi code bên ngoài khi đang giữ lock. Phát hiện bằng thread dump (`jstack`). Database tự phát hiện deadlock và rollback một transaction. Starvation là thread không bao giờ được chạy, livelock là các thread vẫn chạy nhưng nhường nhau mãi.

## Nguồn tham khảo

- [Jenkov: Deadlock](https://jenkov.com/tutorials/java-concurrency/deadlock.html)
- [Jenkov: Deadlock Prevention](https://jenkov.com/tutorials/java-concurrency/deadlock-prevention.html)
- [Jenkov: Starvation and Fairness](https://jenkov.com/tutorials/java-concurrency/starvation-and-fairness.html)
