---
title: "Compare-and-swap và Atomic"
sidebar_label: CAS và Atomic
description: Compare-and-swap là gì, optimistic locking không chặn thread, AtomicInteger, AtomicReference, vấn đề ABA và AtomicStampedReference, LongAdder.
tags: [concurrency, interview]
---

## Câu hỏi phỏng vấn thường gặp

- `AtomicInteger` hoạt động thế nào? Tại sao nó thread-safe mà không cần `synchronized`?
- Compare-and-swap (CAS) là gì?
- Vấn đề ABA là gì? Giải quyết thế nào?
- `AtomicLong` và `LongAdder` khác nhau thế nào?

## Compare-and-swap: "nếu vẫn là giá trị cũ thì mới đổi"

**CAS** là một lệnh **của CPU** (ví dụ `CMPXCHG` trên x86), thực hiện nguyên tử ba việc: so sánh giá trị hiện tại trong bộ nhớ với giá trị **mong đợi**. Nếu bằng nhau thì gán **giá trị mới** và trả về thành công. Nếu không (đã có thread khác sửa) thì không làm gì và trả về thất bại.

Để tăng một bộ đếm bằng CAS, ta dùng vòng lặp:

```java
int current, next;
do {
    current = value.get();          // 1. đọc giá trị hiện tại
    next = current + 1;             // 2. tính giá trị mới
} while (!value.compareAndSet(current, next));  // 3. chỉ ghi nếu không ai sửa trong lúc đó, không thì thử lại
```

## Vì sao CAS nhanh hơn lock?

- Lock là **bi quan** (pessimistic locking): "chắc chắn sẽ có tranh chấp, nên khóa trước cho chắc". Thread không lấy được lock bị **chặn**, hệ điều hành phải cho nó ngủ rồi đánh thức lại, rất tốn kém.
- CAS là **lạc quan** (optimistic locking): "chắc không ai sửa đâu, cứ làm, nếu bị sửa thì làm lại". Thread **không bao giờ bị chặn** (non-blocking), chỉ thử lại.

Khi tranh chấp **thấp đến vừa phải**, CAS nhanh hơn hẳn. Khi tranh chấp **rất cao**, các thread thử lại liên tục và tốn CPU, lúc đó dùng `LongAdder` (xem dưới).

:::tip[Liên hệ: optimistic locking trong database]
Đây chính là ý tưởng của `@Version` trong JPA: `UPDATE ... SET balance = ?, version = version + 1 WHERE id = ? AND version = ?`. Nếu không có dòng nào được cập nhật, nghĩa là ai đó đã sửa trước, và Hibernate ném `OptimisticLockException`. Cùng một tư duy "so sánh rồi mới ghi", chỉ ở tầng khác.
:::

## Các class Atomic

| Class | Dùng cho |
|---|---|
| `AtomicInteger`, `AtomicLong` | Bộ đếm, id tăng dần |
| `AtomicBoolean` | Cờ chỉ được bật một lần (ví dụ "đã khởi tạo chưa") |
| `AtomicReference<V>` | Thay thế nguyên tử một object (thường là object immutable) |
| `AtomicStampedReference<V>` | Như trên, kèm số phiên bản để tránh ABA |
| `AtomicIntegerArray`... | Mảng mà từng phần tử được cập nhật nguyên tử |
| `LongAdder`, `LongAccumulator` | Bộ đếm có tranh chấp rất cao |

Các method hay dùng: `get`, `set`, `incrementAndGet`, `getAndIncrement`, `addAndGet`, `compareAndSet(expected, new)`, và từ Java 8 là `updateAndGet(fn)`, `accumulateAndGet(x, fn)` (tự viết vòng lặp CAS giúp bạn).

```java title="AtomicDemo.java"
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import java.util.concurrent.atomic.AtomicStampedReference;
import java.util.concurrent.atomic.LongAdder;

public class AtomicDemo {
    record Stats(int count, long total) {
        Stats add(long amount) { return new Stats(count + 1, total + amount); }
    }

    public static void main(String[] args) throws InterruptedException {
        AtomicInteger counter = new AtomicInteger();
        AtomicReference<Stats> stats = new AtomicReference<>(new Stats(0, 0));
        AtomicInteger max = new AtomicInteger(Integer.MIN_VALUE);
        LongAdder hits = new LongAdder();
        AtomicBoolean initialized = new AtomicBoolean(false);
        AtomicInteger initCount = new AtomicInteger();

        ExecutorService pool = Executors.newFixedThreadPool(8);
        for (int t = 0; t < 8; t++) {
            int threadNo = t;
            pool.submit(() -> {
                for (int i = 0; i < 10_000; i++) {
                    counter.incrementAndGet();
                    stats.updateAndGet(s -> s.add(5));          // cập nhật NHIỀU field cùng lúc, nguyên tử
                    max.accumulateAndGet(threadNo * 10 + i % 7, Math::max);
                    hits.increment();
                }
                if (initialized.compareAndSet(false, true)) {   // chỉ đúng một thread vào được
                    initCount.incrementAndGet();
                }
            });
        }
        pool.shutdown();
        pool.awaitTermination(10, TimeUnit.SECONDS);

        System.out.println("counter     = " + counter.get());   // 80000
        System.out.println("stats       = " + stats.get());     // Stats[count=80000, total=400000]
        System.out.println("max         = " + max.get());       // 76
        System.out.println("hits        = " + hits.sum());      // 80000
        System.out.println("khởi tạo    = " + initCount.get() + " lần"); // 1

        // Vấn đề ABA và cách AtomicStampedReference phát hiện
        AtomicReference<String> top = new AtomicReference<>("A");
        String seen = top.get();                  // thread 1 đọc được "A"
        top.set("B"); top.set("A");               // thread 2 đổi A → B → A
        System.out.println("CAS thường: " + top.compareAndSet(seen, "C"));  // true: không nhận ra có thay đổi

        AtomicStampedReference<String> ref = new AtomicStampedReference<>("A", 0);
        int[] stampHolder = new int[1];
        String seenRef = ref.get(stampHolder);    // đọc cả giá trị và stamp = 0
        int seenStamp = stampHolder[0];
        ref.compareAndSet("A", "B", 0, 1);
        ref.compareAndSet("B", "A", 1, 2);        // giá trị quay về A nhưng stamp đã là 2
        System.out.println("CAS có stamp: " + ref.compareAndSet(seenRef, "C", seenStamp, seenStamp + 1)); // false
        System.out.println(List.of(ref.getReference(), ref.getStamp()));
    }
}
```

## Vấn đề ABA

CAS chỉ kiểm tra "giá trị có **giống** lúc tôi đọc không", không kiểm tra "có **ai sửa** không". Nếu một thread khác đổi A → B → A, CAS vẫn thành công dù dữ liệu đã thay đổi ở giữa. Với số đếm thì không sao, nhưng với cấu trúc dữ liệu dạng con trỏ (stack, linked list không khóa), điều này có thể làm hỏng dữ liệu.

Cách giải quyết: gắn thêm một **số phiên bản** (stamp) tăng sau mỗi lần sửa. `AtomicStampedReference` so sánh **cả giá trị lẫn stamp**. Đây cũng chính là lý do cột `version` trong optimistic locking của database là số tăng dần.

## AtomicLong và LongAdder

Khi rất nhiều thread cùng tăng một `AtomicLong`, tất cả cùng CAS vào **một ô nhớ**, thất bại và thử lại liên tục. `LongAdder` chia bộ đếm thành **nhiều ô** (mỗi thread thường ghi vào ô riêng), và `sum()` cộng tất cả các ô lại.

| | `AtomicLong` | `LongAdder` |
|---|---|---|
| Tranh chấp cao | Chậm (thử lại CAS nhiều) | **Nhanh** |
| Đọc giá trị | `get()` chính xác ngay lập tức | `sum()` có thể chưa tính các lần tăng đang diễn ra |
| Có `compareAndSet` | Có | Không |
| Dùng cho | Id tăng dần, giá trị cần chính xác từng thời điểm | Bộ đếm thống kê (số request, số lần truy cập) |

## Tự kiểm tra

<details>
<summary>Có hai AtomicInteger là min và max. Cập nhật cả hai thì có nguyên tử không?</summary>

Không. Mỗi biến atomic chỉ đảm bảo thao tác **trên chính nó** là nguyên tử. Cập nhật hai biến là hai thao tác riêng, và thread khác có thể thấy trạng thái nửa vời (min mới, max cũ). Cách sửa: gộp thành một object immutable rồi dùng `AtomicReference` (như `Stats` ở trên), hoặc dùng lock.
</details>

<details>
<summary>Hàm truyền vào updateAndGet có nên có side effect không (ví dụ ghi log, gửi email)?</summary>

Không. Khi CAS thất bại, `updateAndGet` gọi lại hàm đó, nên hàm có thể chạy **nhiều lần**. Hàm phải là pure function, không có side effect.
</details>

## Tóm tắt 30 giây

> CAS là lệnh CPU nguyên tử: chỉ ghi giá trị mới nếu giá trị hiện tại vẫn bằng giá trị mong đợi, không thì thử lại. Đây là cách khóa lạc quan và không chặn thread, nên nhanh hơn lock khi tranh chấp không quá cao. Các class `Atomic*` dùng CAS, và `updateAndGet`/`accumulateAndGet` viết sẵn vòng lặp CAS. Vấn đề ABA (giá trị đổi rồi đổi lại) được giải quyết bằng `AtomicStampedReference` có số phiên bản. Bộ đếm có tranh chấp rất cao thì dùng `LongAdder`.

## Nguồn tham khảo

- [Jenkov: Compare and Swap](https://jenkov.com/tutorials/java-concurrency/compare-and-swap.html)
- [Jenkov: Non-blocking Algorithms](https://jenkov.com/tutorials/java-concurrency/non-blocking-algorithms.html)
- [Jenkov: AtomicInteger](https://jenkov.com/tutorials/java-util-concurrent/atomicinteger.html)
- [Jenkov: AtomicReference](https://jenkov.com/tutorials/java-util-concurrent/atomicreference.html)
- [Jenkov: AtomicStampedReference](https://jenkov.com/tutorials/java-util-concurrent/atomicstampedreference.html)
