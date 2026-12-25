---
title: "Thread: tạo, khởi chạy và virtual thread"
sidebar_label: Thread cơ bản
description: Concurrency khác parallelism, lợi ích và chi phí của đa luồng, tạo thread bằng Runnable, start khác run, vòng đời thread, join, interrupt, daemon thread, virtual thread trong Java 21.
tags: [concurrency, interview]
---

## Câu hỏi phỏng vấn thường gặp

- Concurrency (đồng thời) và parallelism (song song) khác nhau thế nào?
- Có mấy cách tạo thread? Gọi `run()` thay cho `start()` thì sao?
- Một thread có những trạng thái nào?
- Dừng một thread đúng cách như thế nào?
- Virtual thread là gì? Khác platform thread thế nào?

## Concurrency và parallelism

- **Concurrency**: nhiều việc **cùng đang diễn ra** trong một khoảng thời gian, nhưng không nhất thiết chạy cùng một lúc. Một CPU một nhân vẫn chạy concurrent được, bằng cách chuyển qua lại giữa các việc rất nhanh.
- **Parallelism**: nhiều việc chạy **thực sự cùng một lúc** trên nhiều nhân CPU.

Ví dụ: một người nấu ăn vừa luộc rau vừa thái thịt (đổi qua lại) là concurrency. Hai người nấu, mỗi người một việc, là parallelism.

## Vì sao dùng đa luồng, và cái giá phải trả

| Lợi ích | Chi phí |
|---|---|
| Tận dụng CPU khi một việc đang chờ IO (đọc file, gọi database, gọi API) | Thiết kế phức tạp hơn, lỗi khó tái hiện |
| Ứng dụng phản hồi nhanh hơn (UI không bị đứng, server phục vụ nhiều request) | **Context switch**: CPU phải lưu và nạp lại trạng thái mỗi khi đổi thread |
| Tận dụng nhiều nhân CPU | Mỗi platform thread tốn bộ nhớ cho stack (thường khoảng 1 MB) |

## Tạo và khởi chạy thread

```java
// Cách 1 (nên dùng): truyền một Runnable cho Thread
Thread t1 = new Thread(() -> System.out.println("chạy trong " + Thread.currentThread().getName()));
t1.start();

// Cách 2: kế thừa Thread và override run()
class Worker extends Thread {
    @Override public void run() { System.out.println("worker"); }
}
new Worker().start();

// Java 21: builder
Thread t3 = Thread.ofPlatform().name("my-thread").start(() -> System.out.println("platform"));
Thread t4 = Thread.ofVirtual().start(() -> System.out.println("virtual"));
```

Nên dùng `Runnable` thay vì kế thừa `Thread`: tách **việc cần làm** khỏi **cách chạy nó**, nên cùng một `Runnable` có thể đưa cho `Thread`, cho thread pool, hay cho virtual thread. Trong thực tế, gần như luôn dùng `ExecutorService` thay vì tự `new Thread`.

:::caution[Bẫy phỏng vấn: run() khác start()]
`t.run()` chỉ là gọi một method bình thường **trên thread hiện tại**, không có thread mới nào được tạo ra. Chỉ `t.start()` mới tạo thread mới rồi gọi `run()` trên thread đó. Gọi `start()` hai lần trên cùng một thread sẽ ném `IllegalThreadStateException`.
:::

## Vòng đời của thread

```mermaid
stateDiagram-v2
  [*] --> NEW: new Thread()
  NEW --> RUNNABLE: start()
  RUNNABLE --> BLOCKED: chờ vào synchronized
  BLOCKED --> RUNNABLE: lấy được lock
  RUNNABLE --> WAITING: wait() / join() / park()
  WAITING --> RUNNABLE: notify() / thread kia kết thúc
  RUNNABLE --> TIMED_WAITING: sleep(ms) / wait(ms) / join(ms)
  TIMED_WAITING --> RUNNABLE: hết giờ / được đánh thức
  RUNNABLE --> TERMINATED: run() kết thúc
  TERMINATED --> [*]
```

`RUNNABLE` trong Java gồm cả "đang chạy" lẫn "sẵn sàng chạy, đang chờ CPU". Java không tách hai trạng thái này.

## join, sleep, interrupt, daemon

```java title="ThreadBasicsDemo.java"
public class ThreadBasicsDemo {
    public static void main(String[] args) throws InterruptedException {
        // join: chờ thread khác chạy xong
        Thread worker = new Thread(() -> System.out.println("worker đang làm việc"), "worker-1");
        System.out.println(worker.getState());      // NEW
        worker.start();
        worker.join();                              // main dừng ở đây cho tới khi worker xong
        System.out.println(worker.getState());      // TERMINATED

        // interrupt: YÊU CẦU thread dừng, thread tự quyết định cách dừng
        Thread looper = new Thread(() -> {
            int count = 0;
            while (!Thread.currentThread().isInterrupted()) {
                count++;
                try {
                    Thread.sleep(10);
                } catch (InterruptedException e) {
                    // sleep bị ngắt sẽ XÓA cờ interrupt, nên phải đặt lại để vòng while thấy được
                    Thread.currentThread().interrupt();
                }
            }
            System.out.println("looper dừng gọn gàng");
        });
        looper.start();
        Thread.sleep(50);
        looper.interrupt();
        looper.join();

        // daemon: JVM không chờ daemon thread khi thoát
        Thread daemon = new Thread(() -> {
            while (true) { Thread.onSpinWait(); }
        });
        daemon.setDaemon(true);                     // phải gọi TRƯỚC start()
        daemon.start();

        // virtual thread (Java 21)
        Thread vt = Thread.ofVirtual().start(() -> System.out.println("virtual? " + Thread.currentThread().isVirtual()));
        vt.join();
        System.out.println("main kết thúc, JVM thoát dù daemon vẫn đang chạy");
    }
}
```

**Dừng thread đúng cách:** Java không có cách an toàn để "giết" một thread từ bên ngoài (`Thread.stop()` đã bị loại bỏ vì có thể để dữ liệu ở trạng thái nửa vời). Thay vào đó, dùng `interrupt()` để **gửi yêu cầu**, và thread đang chạy phải tự kiểm tra `isInterrupted()` hoặc bắt `InterruptedException` để dừng.

:::caution[Bẫy: nuốt InterruptedException]
`catch (InterruptedException e) {}` là lỗi phổ biến. Khi exception này được ném ra, cờ interrupt đã bị xóa, nên nếu nuốt nó thì yêu cầu dừng biến mất. Hoặc ném tiếp exception, hoặc gọi lại `Thread.currentThread().interrupt()`.
:::

## Virtual thread (Java 21)

**Platform thread** (thread truyền thống) ánh xạ 1-1 với thread của hệ điều hành: tốn bộ nhớ, tạo chậm, mỗi máy chỉ chạy được vài nghìn cái. Khi một platform thread chờ database, thread của hệ điều hành cũng nằm chờ theo.

**Virtual thread** do JVM quản lý, rất nhẹ (vài trăm byte đến vài KB), nên tạo được **hàng triệu** cái. JVM **gắn** (mount) virtual thread lên một số ít platform thread gọi là **carrier thread**. Khi virtual thread gặp thao tác chờ IO, JVM **tháo** nó ra khỏi carrier, và carrier đó chạy virtual thread khác.

```java
try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
    for (int i = 0; i < 10_000; i++) {
        executor.submit(() -> { Thread.sleep(1000); return null; }); // 10.000 việc chờ, xong sau khoảng 1 giây
    }
}
```

| | Platform thread | Virtual thread |
|---|---|---|
| Quản lý bởi | Hệ điều hành | JVM |
| Chi phí | Khoảng 1 MB stack, tạo chậm | Rất nhẹ, tạo nhanh |
| Số lượng | Vài nghìn | Hàng triệu |
| Hợp với | Việc nặng về CPU | Việc **chờ IO** nhiều (web, gọi API, database) |
| Có cần pool không | Có | **Không**: mỗi việc một virtual thread |

:::tip[Góc senior: cập nhật so với Jenkov]
- Jenkov ghi virtual thread là "preview". Từ **Java 21** (JEP 444), đây là tính năng chính thức.
- **Pinning**: trong Java 21, virtual thread chờ bên trong khối `synchronized` sẽ bị **ghim** vào carrier và không tháo ra được, làm mất lợi ích. Lời khuyên lúc đó là dùng `ReentrantLock` thay cho `synchronized` ở những chỗ có chờ IO. Từ **Java 24** (JEP 491), `synchronized` không còn gây pinning nữa.
- Virtual thread **không làm code chạy nhanh hơn**, mà giúp chạy được **nhiều việc chờ cùng lúc hơn**. Với việc nặng về CPU, chúng không giúp gì.
- Spring Boot 3.2+ bật virtual thread cho xử lý request bằng `spring.threads.virtual.enabled=true`.
:::

## Tự kiểm tra

<details>
<summary>Thread.sleep() có nhả lock (monitor) đang giữ không?</summary>

Không. `sleep` giữ nguyên mọi lock đang giữ. Ngược lại, `wait()` **nhả** lock của object mà nó được gọi trên đó trong lúc chờ.
</details>

<details>
<summary>Chương trình có một thread không phải daemon đang chạy vòng lặp vô hạn. main() kết thúc thì JVM có thoát không?</summary>

Không. JVM chỉ thoát khi mọi thread **không phải daemon** đã kết thúc. Thread daemon (như thread của garbage collector) không giữ JVM lại.
</details>

## Tóm tắt 30 giây

> Concurrency là nhiều việc cùng diễn ra (có thể xen kẽ), parallelism là nhiều việc chạy thật sự cùng lúc trên nhiều nhân. Tạo thread bằng cách truyền `Runnable` cho `Thread`, gọi `start()` chứ không phải `run()`. Thread có các trạng thái NEW, RUNNABLE, BLOCKED, WAITING, TIMED_WAITING, TERMINATED. Dừng thread bằng `interrupt()` kết hợp với việc thread tự kiểm tra cờ, và không nuốt `InterruptedException`. Virtual thread (chính thức từ Java 21) rất nhẹ, hợp với việc chờ IO nhiều, và không cần dùng pool.

## Nguồn tham khảo

- [Jenkov: Multithreading Benefits](https://jenkov.com/tutorials/java-concurrency/benefits.html)
- [Jenkov: Multithreading Costs](https://jenkov.com/tutorials/java-concurrency/costs.html)
- [Jenkov: Concurrency vs. Parallelism](https://jenkov.com/tutorials/java-concurrency/concurrency-vs-parallelism.html)
- [Jenkov: Creating and Starting Java Threads](https://jenkov.com/tutorials/java-concurrency/creating-and-starting-threads.html)
- [Jenkov: Java Virtual Threads](https://jenkov.com/tutorials/java-concurrency/java-virtual-threads.html)
