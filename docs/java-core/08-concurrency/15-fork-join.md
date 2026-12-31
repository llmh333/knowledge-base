---
title: "ForkJoinPool"
description: Chia để trị với fork và join, RecursiveTask và RecursiveAction, work stealing, common pool dùng chung với parallel stream và CompletableFuture, khi nào nên và không nên dùng.
tags: [concurrency, interview]
---

## Câu hỏi phỏng vấn thường gặp

- `ForkJoinPool` là gì? Khác `ThreadPoolExecutor` thế nào?
- Work stealing là gì?
- Parallel stream chạy trên thread pool nào?

## Bản chất: chia để trị song song

**Fork/join** là cách song song hóa bài toán **chia để trị**:

1. **Fork** (tách): nếu việc đủ nhỏ thì làm luôn. Nếu không, chia thành các việc con và giao chúng cho các thread khác.
2. **Join** (gộp): chờ các việc con xong rồi gộp kết quả lại.

```mermaid
flowchart TB
  A["Tổng 1..8"] --> B["Tổng 1..4"]
  A --> C["Tổng 5..8"]
  B --> D["1..2"]
  B --> E["3..4"]
  C --> F["5..6"]
  C --> G["7..8"]
```

## RecursiveTask và RecursiveAction

| Class | Trả về kết quả | Ví dụ |
|---|---|---|
| `RecursiveTask<V>` | Có | Tính tổng, tìm max, đếm |
| `RecursiveAction` | Không | Sắp xếp mảng tại chỗ, biến đổi từng phần tử |

Cả hai đều cài đặt method `compute()`. Mẫu chuẩn: nếu việc nhỏ hơn một ngưỡng (threshold) thì tính tuần tự, nếu không thì chia đôi, `fork()` một nửa, tự tính nửa còn lại, rồi `join()`.

```java title="ForkJoinDemo.java"
import java.util.concurrent.ForkJoinPool;
import java.util.concurrent.RecursiveTask;
import java.util.stream.LongStream;

public class ForkJoinDemo {
    static class SumTask extends RecursiveTask<Long> {
        private static final int THRESHOLD = 10_000;   // nhỏ hơn ngưỡng thì tính tuần tự
        private final long[] numbers;
        private final int from, to;

        SumTask(long[] numbers, int from, int to) {
            this.numbers = numbers;
            this.from = from;
            this.to = to;
        }

        @Override
        protected Long compute() {
            if (to - from <= THRESHOLD) {
                long sum = 0;
                for (int i = from; i < to; i++) sum += numbers[i];
                return sum;
            }
            int mid = (from + to) >>> 1;
            SumTask left = new SumTask(numbers, from, mid);
            SumTask right = new SumTask(numbers, mid, to);
            left.fork();                        // giao nửa trái cho thread khác (có thể bị "đánh cắp")
            long rightResult = right.compute(); // thread hiện tại tự làm nửa phải
            long leftResult = left.join();      // chờ nửa trái
            return leftResult + rightResult;
        }
    }

    public static void main(String[] args) {
        long[] numbers = LongStream.rangeClosed(1, 10_000_000).toArray();

        ForkJoinPool pool = ForkJoinPool.commonPool();
        long sum = pool.invoke(new SumTask(numbers, 0, numbers.length));
        System.out.println("fork/join: " + sum);                          // 50000005000000

        // Parallel stream làm cùng việc đó, cũng chạy trên common pool
        System.out.println("parallel:  " + LongStream.of(numbers).parallel().sum());

        System.out.println("common pool có " + pool.getParallelism() + " thread (thường = số nhân CPU - 1)");
    }
}
```

:::caution[Bẫy: gọi fork() cho cả hai nửa]
Viết `left.fork(); right.fork(); return left.join() + right.join();` khiến thread hiện tại chỉ ngồi chờ, lãng phí một thread. Cách đúng: `fork()` một nửa, **tự `compute()`** nửa còn lại, rồi mới `join()`. Ngoài ra, `join()` nửa được fork **sau cùng**.
:::

## Work stealing

Khác `ThreadPoolExecutor` dùng **một hàng đợi chung**, trong `ForkJoinPool` **mỗi thread có hàng đợi hai đầu (deque) riêng**:
- Thread đưa việc con mình tạo ra vào **đầu** deque của chính nó và lấy việc từ đó (LIFO, nên dữ liệu vừa dùng còn nóng trong cache).
- Thread nào **hết việc** sẽ **"đánh cắp"** việc từ **cuối** deque của thread khác. Việc ở cuối thường là việc lớn được tách ra sớm, nên mỗi lần đánh cắp được nhiều việc, ít phải tranh chấp.

Nhờ vậy các thread luôn bận, kể cả khi các nhánh việc có kích thước không đều nhau.

| | `ThreadPoolExecutor` | `ForkJoinPool` |
|---|---|---|
| Hàng đợi | Một hàng đợi chung | Mỗi thread một deque, có work stealing |
| Hợp với | Các việc **độc lập**, đặc biệt là chờ IO | Việc **chia để trị**, nặng về CPU, các việc con nhỏ |
| Được dùng bởi | Code của bạn, `@Async` | Parallel stream, `CompletableFuture` khi không truyền executor |

## Common pool

`ForkJoinPool.commonPool()` là pool **dùng chung cho cả JVM**, có khoảng **số nhân CPU trừ 1** thread. Nó được dùng bởi:
- parallel stream,
- `CompletableFuture.supplyAsync(...)` khi không truyền executor,
- các `ForkJoinTask` bạn tự gọi qua `commonPool()`.

Vì vậy, **một chỗ nào đó chặn thread của common pool** (chờ IO, `sleep`, chờ lock) sẽ làm chậm **mọi** parallel stream và `CompletableFuture` khác trong ứng dụng. Đây là lý do việc chờ IO không được chạy trên common pool.

## Khi nào nên dùng fork/join?

- **Nên**: bài toán chia để trị trên dữ liệu lớn, nặng về CPU (xử lý mảng lớn, duyệt cây, sắp xếp song song: `Arrays.parallelSort` dùng fork/join).
- **Không nên**: việc chờ IO, việc nhỏ (chi phí chia việc lớn hơn lợi ích), hoặc trong ứng dụng web nơi mỗi request đã có thread riêng.
- Trong thực tế, bạn hiếm khi tự viết `RecursiveTask`. Hiểu fork/join chủ yếu để hiểu **parallel stream chạy thế nào** và vì sao phải cẩn thận với nó.

## Tự kiểm tra

<details>
<summary>Đặt ngưỡng THRESHOLD = 1 có tốt không?</summary>

Không. Mỗi phần tử trở thành một task, và chi phí tạo, fork, join hàng triệu task nhỏ sẽ lớn hơn nhiều so với việc tính toán. Ngưỡng nên đủ lớn để mỗi task làm một lượng việc đáng kể (thường từ vài nghìn tới vài chục nghìn phép tính đơn giản), và nên đo đạc để chọn.
</details>

<details>
<summary>Một parallel stream bên trong gọi API qua mạng cho từng phần tử. Ảnh hưởng tới phần còn lại của ứng dụng thế nào?</summary>

Các thread của common pool bị chặn khi chờ mạng. Pool chỉ có khoảng số nhân CPU trừ 1 thread, nên nhanh chóng bị chiếm hết, và mọi parallel stream hay `CompletableFuture` khác dùng common pool đều phải chờ. Với việc chờ IO, dùng executor riêng hoặc virtual thread.
</details>

## Tóm tắt 30 giây

> `ForkJoinPool` chạy các bài toán chia để trị: chia việc lớn thành việc nhỏ (fork), rồi gộp kết quả (join), với `RecursiveTask` khi có kết quả và `RecursiveAction` khi không có. Mỗi thread có deque riêng, và thread hết việc sẽ đánh cắp việc từ thread khác (work stealing). Common pool dùng chung cho parallel stream và `CompletableFuture` không có executor, chỉ có khoảng số nhân CPU trừ 1 thread, nên không bao giờ chạy việc chờ IO trên đó.

## Nguồn tham khảo

- [Jenkov: Java ForkJoinPool](https://jenkov.com/tutorials/java-util-concurrent/java-fork-and-join-forkjoinpool.html)
