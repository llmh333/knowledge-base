---
title: "Java Memory Model và happens-before"
sidebar_label: Java Memory Model
description: Stack và heap theo từng thread, CPU cache và vấn đề visibility, sắp xếp lại lệnh (instruction reordering), quan hệ happens-before, false sharing.
tags: [concurrency, interview]
---

## Câu hỏi phỏng vấn thường gặp

- Java Memory Model (JMM) là gì?
- Visibility problem là gì? Tại sao một thread có thể không thấy giá trị thread khác vừa ghi?
- Happens-before là gì? Kể vài quy tắc happens-before.

## Bộ nhớ trong JVM: stack riêng, heap chung

- Mỗi thread có **stack riêng**, chứa biến cục bộ (kiểu nguyên thủy và tham chiếu) và các lời gọi method. Thread khác không nhìn thấy stack này.
- Mọi **object** nằm trên **heap**, được tất cả thread dùng chung. Field của object, kể cả field kiểu nguyên thủy, cũng nằm trên heap.

Vì vậy chỉ dữ liệu trên heap (field của object dùng chung, biến static) mới gây ra vấn đề đa luồng.

## Phần cứng thật: mỗi nhân CPU có cache riêng

```mermaid
flowchart TB
  subgraph CPU1["Nhân CPU 1"]
    R1["Thanh ghi"] --- C1["Cache L1/L2"]
  end
  subgraph CPU2["Nhân CPU 2"]
    R2["Thanh ghi"] --- C2["Cache L1/L2"]
  end
  C1 --- RAM["RAM (bộ nhớ chính)"]
  C2 --- RAM
```

Để chạy nhanh, mỗi nhân CPU đọc và ghi vào **cache** của chính nó, rồi lúc nào đó mới ghi về RAM. Điều này gây ra hai vấn đề:

### 1. Visibility (khả năng nhìn thấy)

Thread A (nhân 1) ghi `running = false` vào cache của nhân 1. Thread B (nhân 2) vẫn đọc `running` từ cache hoặc thanh ghi của nhân 2, nên **không bao giờ thấy** giá trị mới. Thêm vào đó, trình biên dịch JIT có thể đưa việc đọc biến ra khỏi vòng lặp vì "trong vòng lặp không ai sửa nó".

```java
// Có thể chạy MÃI MÃI: thread worker không bao giờ thấy running = false
static boolean running = true;

new Thread(() -> { while (running) { } }).start();
Thread.sleep(100);
running = false;   // sửa: khai báo "static volatile boolean running"
```

### 2. Instruction reordering (sắp xếp lại lệnh)

Trình biên dịch, JIT và CPU được phép **đổi thứ tự** các lệnh để chạy nhanh hơn, miễn là **thread hiện tại** không nhận ra sự khác biệt. Nhưng thread khác có thể thấy các lệnh theo thứ tự đã bị đổi:

```java
// Thread A                     // Thread B
data = 42;                      if (ready) {
ready = true;                       System.out.println(data);  // có thể in ra 0!
                                }
```

Với thread A, đổi thứ tự hai lệnh ghi không ảnh hưởng gì, nên chúng có thể bị đổi. Khi đó thread B thấy `ready = true` trước khi `data = 42` được ghi.

## Java Memory Model và happens-before

**Java Memory Model** là bản đặc tả quy định **khi nào** một thread được đảm bảo thấy được những gì thread khác đã ghi. Công cụ chính là quan hệ **happens-before**: nếu hành động X happens-before hành động Y, thì mọi thứ X ghi (và mọi thứ trước X) đều được đảm bảo hiển thị cho Y, và không bị đổi thứ tự qua ranh giới này.

Các quy tắc happens-before quan trọng:

| Quy tắc | Ý nghĩa |
|---|---|
| **Thứ tự trong một thread** | Trong cùng thread, lệnh viết trước happens-before lệnh viết sau |
| **Monitor lock** | `unlock` (thoát khối `synchronized`) happens-before lần `lock` tiếp theo **trên cùng object** |
| **volatile** | Ghi biến `volatile` happens-before mọi lần đọc sau đó biến đó |
| **Thread start** | `t.start()` happens-before mọi lệnh trong thread `t` |
| **Thread join** | Mọi lệnh trong thread `t` happens-before lúc `t.join()` trả về |
| **Bắc cầu** | A happens-before B, B happens-before C thì A happens-before C |
| **Thư viện** | Đưa vào `BlockingQueue`, `ConcurrentHashMap`, `Future`... happens-before lúc thread khác lấy ra |

Nhờ quy tắc **volatile cộng bắc cầu**, ví dụ `data`/`ready` ở trên được sửa chỉ bằng cách khai báo `volatile boolean ready`: lệnh ghi `data = 42` đứng trước lệnh ghi `ready` (volatile), nên thread B đã thấy `ready = true` thì chắc chắn thấy `data = 42`.

```java title="HappensBeforeDemo.java"
public class HappensBeforeDemo {
    static int data = 0;
    static volatile boolean ready = false;

    public static void main(String[] args) throws InterruptedException {
        Thread reader = new Thread(() -> {
            while (!ready) {
                Thread.onSpinWait();               // đọc volatile mỗi vòng, chắc chắn thấy giá trị mới
            }
            System.out.println("data = " + data);  // luôn là 42 nhờ happens-before của volatile
        });
        reader.start();

        data = 42;      // ghi thường, nhưng đứng TRƯỚC lệnh ghi volatile
        ready = true;   // ghi volatile: "xuất bản" mọi thứ đã ghi trước nó
        reader.join();

        // Quy tắc join: mọi thứ thread kia ghi đều thấy được sau join()
        int[] result = new int[1];
        Thread worker = new Thread(() -> result[0] = 99);
        worker.start();
        worker.join();
        System.out.println("result = " + result[0]); // 99, đảm bảo bởi join
    }
}
```

## False sharing: vấn đề hiệu năng

CPU không đọc và ghi cache theo từng byte, mà theo **cache line** (thường 64 byte). Nếu hai biến được hai thread khác nhau ghi liên tục mà **nằm chung một cache line**, mỗi lần một thread ghi sẽ làm cache line ở nhân kia bị vô hiệu hóa, dù hai thread không hề dùng chung biến nào. Kết quả là chạy chậm hẳn đi.

Cách sửa là thêm khoảng đệm (padding) giữa các biến, hoặc dùng annotation `@jdk.internal.vm.annotation.Contended` (cần bật thêm tùy chọn JVM). Trong thực tế bạn hiếm khi phải tự làm việc này, nhưng nên biết vì đây là lý do `LongAdder` nhanh hơn `AtomicLong` khi nhiều thread cùng tăng một bộ đếm.

## Tự kiểm tra

<details>
<summary>Vì sao vòng lặp while (!stop) với stop không phải volatile có thể chạy mãi mãi, dù thread khác đã gán stop = true?</summary>

Không có quan hệ happens-before giữa lệnh ghi và lệnh đọc, nên JVM không có nghĩa vụ làm giá trị mới hiển thị. Trên thực tế, JIT có thể đưa việc đọc `stop` ra khỏi vòng lặp (đọc một lần duy nhất), hoặc thread đọc mãi giá trị trong cache. Khai báo `volatile` hoặc đọc và ghi trong `synchronized` sẽ giải quyết.
</details>

<details>
<summary>Hai thread đồng bộ trên hai object khác nhau thì có happens-before không?</summary>

Không. Quy tắc monitor lock chỉ áp dụng cho `unlock` và `lock` **trên cùng một object**. Đồng bộ trên hai object khác nhau không đảm bảo visibility hay loại trừ lẫn nhau.
</details>

## Tóm tắt 30 giây

> Mỗi thread có stack riêng, còn object nằm trên heap dùng chung. Vì mỗi nhân CPU có cache riêng và lệnh có thể bị sắp xếp lại, một thread có thể không thấy, hoặc thấy sai thứ tự, những gì thread khác ghi. Java Memory Model giải quyết bằng quan hệ happens-before: unlock trước lock trên cùng monitor, ghi volatile trước đọc volatile, `start()` trước thân thread, thân thread trước khi `join()` trả về, và có tính bắc cầu. False sharing là vấn đề hiệu năng khi các biến của các thread khác nhau nằm chung một cache line.

## Nguồn tham khảo

- [Jenkov: Java Memory Model](https://jenkov.com/tutorials/java-concurrency/java-memory-model.html)
- [Jenkov: Java Happens Before Guarantee](https://jenkov.com/tutorials/java-concurrency/java-happens-before-guarantee.html)
- [Jenkov: CPU Cache Coherence in Java Concurrency](https://jenkov.com/tutorials/java-concurrency/cache-coherence-in-java-concurrency.html)
- [Jenkov: False Sharing in Java](https://jenkov.com/tutorials/java-concurrency/false-sharing.html)
