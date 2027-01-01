---
title: "Race condition và thread safety"
sidebar_label: Race condition
description: Hai dạng race condition read-modify-write và check-then-act, critical section, khi nào code là thread-safe, quy tắc thread control escape, immutable object.
tags: [concurrency]
---

## Câu hỏi tự hỏi

- Race condition là gì? Cho ví dụ.
- `count++` có thread-safe không? Tại sao?
- Thế nào là thread-safe? Biến cục bộ có thread-safe không?
- Tại sao immutable object luôn thread-safe?

## Race condition là gì?

**Race condition** xảy ra khi kết quả của chương trình **phụ thuộc vào thứ tự chạy** của các thread, mà thứ tự đó không kiểm soát được. Đoạn code mà nhiều thread cùng truy cập vào tài nguyên dùng chung và có thể gây race condition gọi là **critical section**.

Có hai dạng hay gặp:

### 1. Read-modify-write: đọc, sửa, ghi

`count++` trông như một lệnh, nhưng thực ra là **ba bước**: đọc `count`, cộng 1, ghi lại. Hai thread có thể xen vào giữa nhau:

```
Thread A: đọc count = 5
Thread B: đọc count = 5
Thread A: ghi count = 6
Thread B: ghi count = 6      ← mất một lần tăng, đáng ra phải là 7
```

### 2. Check-then-act: kiểm tra rồi hành động

```java
if (!map.containsKey(key)) {   // A và B cùng kiểm tra: đều thấy chưa có
    map.put(key, value);       // cả hai cùng put, bản của ai được giữ thì tùy may rủi
}
```

Đây chính là lỗi kinh điển của lazy singleton không đồng bộ, hoặc "kiểm tra còn hàng rồi trừ kho".

```java title="RaceConditionDemo.java"
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

public class RaceConditionDemo {
    static int unsafeCount = 0;
    static int syncCount = 0;
    static final AtomicInteger atomicCount = new AtomicInteger();

    static synchronized void incrementSync() { syncCount++; }

    public static void main(String[] args) throws InterruptedException {
        ExecutorService pool = Executors.newFixedThreadPool(4);
        for (int t = 0; t < 4; t++) {
            pool.submit(() -> {
                for (int i = 0; i < 100_000; i++) {
                    unsafeCount++;                 // read-modify-write không được bảo vệ
                    incrementSync();               // cách 1: synchronized
                    atomicCount.incrementAndGet(); // cách 2: atomic (compare-and-swap)
                }
            });
        }
        pool.shutdown();
        pool.awaitTermination(10, TimeUnit.SECONDS);

        System.out.println("Mong đợi:     400000");
        System.out.println("unsafe:       " + unsafeCount + " (thường nhỏ hơn, mỗi lần chạy một khác)");
        System.out.println("synchronized: " + syncCount);
        System.out.println("atomic:       " + atomicCount.get());
    }
}
```

## Cách phòng tránh race condition

1. **Không chia sẻ**: mỗi thread dùng dữ liệu riêng (biến cục bộ, `ThreadLocal`).
2. **Không thay đổi**: dữ liệu dùng chung là immutable.
3. **Đồng bộ hóa**: `synchronized`, `Lock`, biến atomic, hoặc concurrent collection, để critical section chạy như **một khối không thể chia cắt** (atomic).

Lưu ý về hiệu năng: critical section càng **nhỏ** càng tốt. Đồng bộ cả method dài trong khi chỉ một dòng cần bảo vệ sẽ khiến các thread phải xếp hàng vô ích.

## Thế nào là thread-safe?

Code là **thread-safe** khi nhiều thread gọi đồng thời mà vẫn cho kết quả đúng, không cần người gọi đồng bộ thêm.

| Loại dữ liệu | Có thread-safe không |
|---|---|
| **Biến cục bộ kiểu nguyên thủy** | Luôn an toàn: mỗi thread có stack riêng |
| **Biến cục bộ tham chiếu tới object** | An toàn nếu object **không thoát ra** khỏi method (không được trả về, không gán vào field, không truyền cho thread khác) |
| **Field của object** (dữ liệu trên heap) | Không an toàn nếu nhiều thread cùng truy cập vào **cùng một object** |

Quy tắc chung (**thread control escape**): nếu một tài nguyên được tạo, dùng và bỏ đi hoàn toàn trong phạm vi kiểm soát của một thread, và không bao giờ thoát ra ngoài thread đó, thì việc dùng nó là thread-safe.

```java
public void handle() {
    StringBuilder sb = new StringBuilder();   // an toàn: chỉ thread này thấy sb
    sb.append("xin chào");
    System.out.println(sb);
}

private final StringBuilder shared = new StringBuilder();
public void handleShared() {
    shared.append("xin chào");                // KHÔNG an toàn nếu nhiều thread cùng gọi trên cùng object
}
```

:::caution[Bẫy: Spring bean là singleton]
Mặc định, mỗi `@Service`/`@Controller` trong Spring chỉ có **một object duy nhất**, được mọi request (mọi thread) dùng chung. Vì vậy **đừng lưu trạng thái của request vào field của bean**: field đó bị các request khác ghi đè lẫn nhau. Bean nên stateless, dữ liệu theo request thì dùng biến cục bộ hoặc tham số.
:::

## Immutable object: thread-safe một cách tự nhiên

Object không thể thay đổi sau khi tạo thì không ai sửa được nó, nên không có race condition. `String`, `Integer`, `LocalDate`, `record` với các field immutable đều là ví dụ.

Nhưng chú ý: object immutable **không có nghĩa là biến trỏ tới nó thread-safe**.

```java
private ImmutableValue value = new ImmutableValue(0);

public void add(int n) {
    this.value = this.value.add(n);   // vẫn là read-modify-write trên FIELD value → race condition!
}
```

Object `ImmutableValue` thì an toàn, nhưng việc đọc rồi gán lại field `value` vẫn là hai bước. Cần `synchronized` hoặc `AtomicReference`.

## Tự kiểm tra

<details>
<summary>Dùng ConcurrentHashMap rồi viết if (!map.containsKey(k)) map.put(k, v) có an toàn không?</summary>

Không. Từng method đơn lẻ của `ConcurrentHashMap` là thread-safe, nhưng **chuỗi hai lời gọi** vẫn là check-then-act. Dùng thao tác nguyên tử có sẵn: `map.putIfAbsent(k, v)` hoặc `map.computeIfAbsent(k, ...)`.
</details>

<details>
<summary>Đánh dấu field là volatile có làm count++ an toàn không?</summary>

Không. `volatile` chỉ đảm bảo các thread **thấy** giá trị mới nhất, không làm ba bước đọc, cộng, ghi thành một khối. Cần `synchronized` hoặc `AtomicInteger`.
</details>

## Thực hành

### 1. Đoán kết quả

Hai thread cùng chạy `count++` **hai lần**, `count` bắt đầu từ 0. Kết quả cuối có thể là những số nào? Chương trình dưới đây thử mọi cách xen kẽ, với `count++` gồm hai bước: đọc, rồi ghi.

```java title="Interleavings.java"
import java.util.TreeSet;

public class Interleavings {
    static final TreeSet<Integer> results = new TreeSet<>();

    /** stepA, stepB: số bước mỗi thread đã làm. regA, regB: giá trị mỗi thread đã đọc. */
    static void explore(int stepA, int regA, int stepB, int regB, int count) {
        if (stepA == 4 && stepB == 4) {
            results.add(count);
            return;
        }
        if (stepA < 4) {
            if (stepA % 2 == 0) explore(stepA + 1, count, stepB, regB, count);   // A đọc
            else explore(stepA + 1, regA, stepB, regB, regA + 1);                // A ghi
        }
        if (stepB < 4) {
            if (stepB % 2 == 0) explore(stepA, regA, stepB + 1, count, count);   // B đọc
            else explore(stepA, regA, stepB + 1, regB, regB + 1);                // B ghi
        }
    }

    public static void main(String[] args) {
        explore(0, 0, 0, 0, 0);
        System.out.println("Các kết quả có thể: " + results);
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
Các kết quả có thể: [2, 3, 4]
```

- 4: hai thread không xen vào nhau.
- 3: một lần tăng bị mất.
- 2: cả hai cùng đọc 0 và cùng ghi 1, rồi cùng đọc 1 và cùng ghi 2. Mất một nửa số lần tăng.
- Không bao giờ nhiều hơn 4, và cũng không thể là 0.

Test chạy ra 4 mười lần liên tiếp không chứng minh được gì: cách xen kẽ xấu vẫn có thể xảy ra ở lần thứ mười một.
</details>

### 2. Sửa lỗi

Còn 5 vé nhưng bán ra nhiều hơn 5. Sửa `buy`.

```java title="Oversell.java"
import java.util.ArrayList;
import java.util.List;

public class Oversell {
    static int left = 5;
    static int sold = 0;

    static void buy() {
        if (left > 0) {
            pause();            // giả lập thời gian thanh toán
            synchronized (Oversell.class) {
                left--;
                sold++;
            }
        }
    }

    static void pause() {
        try {
            Thread.sleep(20);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    public static void main(String[] args) throws InterruptedException {
        List<Thread> buyers = new ArrayList<>();
        for (int i = 0; i < 20; i++) {
            Thread t = new Thread(Oversell::buy);
            t.start();
            buyers.add(t);
        }
        for (Thread t : buyers) t.join();
        System.out.println(sold == 5 ? "Bán đúng 5 vé" : "Bán quá số vé, còn lại là số âm: " + (left < 0));
    }
}
```

<details>
<summary>Lời giải</summary>

Phần trừ vé có khóa, nhưng phần **kiểm tra** nằm ngoài. Nhiều thread cùng thấy `left > 0` trước khi ai kịp trừ. Kiểm tra và hành động phải nằm trong cùng một lần giữ khóa.

Giữ khóa suốt lúc thanh toán thì đúng nhưng chậm. Thực tế thường giữ chỗ trước (trừ vé trong khóa), thanh toán sau, thất bại thì trả lại.

```java
static synchronized void buy() {
    if (left > 0) {
        pause();            // giả lập thời gian thanh toán
        left--;
        sold++;
    }
}
```
</details>

### 3. Tự viết

Viết `reserve` đặt nhiều ghế một lúc: hoặc đặt được **tất cả**, hoặc không đặt ghế nào. Phải đúng khi nhiều thread cùng gọi.

```java title="SeatBooking.java"
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

public class SeatBooking {
    private final Map<Integer, String> owner = new HashMap<>();

    boolean reserve(String user, List<Integer> seats) {
        return false;    // TODO
    }
    String ownerOf(int seat) { return owner.get(seat); }    // TODO: có an toàn không?

    public static void main(String[] args) throws InterruptedException {
        SeatBooking b = new SeatBooking();
        check("đặt ghế trống", true, b.reserve("an", List.of(1, 2)));
        check("trùng một ghế thì thất bại", false, b.reserve("binh", List.of(2, 3)));
        check("ghế 3 không bị giữ dở dang", null, b.ownerOf(3));

        int wrong = 0, winners = 0;
        for (int round = 0; round < 50; round++) {
            SeatBooking hall = new SeatBooking();
            AtomicInteger ok = new AtomicInteger();
            List<Thread> threads = new ArrayList<>();
            for (int i = 0; i < 20; i++) {
                String user = "u" + i;
                Thread t = new Thread(() -> { if (hall.reserve(user, List.of(7, 8, 9))) ok.incrementAndGet(); });
                threads.add(t);
                t.start();
            }
            for (Thread t : threads) t.join();
            winners += ok.get();
            String first = hall.ownerOf(7);
            if (first == null || !first.equals(hall.ownerOf(8)) || !first.equals(hall.ownerOf(9))) wrong++;
        }
        check("mỗi vòng đúng một người thắng", 50, winners);
        check("ba ghế luôn cùng chủ", 0, wrong);
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- Kiểm tra hết mọi ghế trước, rồi mới ghi. Cả hai bước trong cùng một `synchronized`.
- Method chỉ đọc cũng cần khóa, vì `HashMap` có thể đang bị sửa.
</details>

<details>
<summary>Lời giải</summary>

Đổi `HashMap` thành `ConcurrentHashMap` mà bỏ `synchronized` thì vẫn sai: từng thao tác an toàn, nhưng cả chuỗi "kiểm tra 3 ghế rồi ghi 3 ghế" thì không.

```java
synchronized boolean reserve(String user, List<Integer> seats) {
    for (int s : seats) {
        if (owner.containsKey(s)) return false;
    }
    for (int s : seats) owner.put(s, user);
    return true;
}
synchronized String ownerOf(int seat) { return owner.get(seat); }
```
</details>

## Tóm tắt 30 giây

> Race condition xảy ra khi kết quả phụ thuộc thứ tự chạy của các thread. Hai dạng hay gặp là read-modify-write (`count++`) và check-then-act (kiểm tra rồi mới put). Phòng tránh bằng cách không chia sẻ dữ liệu, dùng dữ liệu immutable, hoặc đồng bộ hóa critical section bằng `synchronized`, `Lock`, atomic. Biến cục bộ thread-safe nếu không thoát ra khỏi thread. Object immutable an toàn, nhưng field trỏ tới nó vẫn cần bảo vệ khi bị gán lại.

## Nguồn tham khảo

- [Jenkov: Race Conditions and Critical Sections](https://jenkov.com/tutorials/java-concurrency/race-conditions-and-critical-sections.html)
- [Jenkov: Thread Safety and Shared Resources](https://jenkov.com/tutorials/java-concurrency/thread-safety.html)
- [Jenkov: Thread Safety and Immutability](https://jenkov.com/tutorials/java-concurrency/thread-safety-and-immutability.html)
