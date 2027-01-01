---
title: "ForkJoinPool"
description: Chia để trị với fork và join, RecursiveTask và RecursiveAction, work stealing, common pool dùng chung với parallel stream và CompletableFuture, khi nào nên và không nên dùng.
tags: [concurrency]
---

## Câu hỏi tự hỏi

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

## Thực hành

### 1. Đoán kết quả

Task chia đôi cho tới khi còn không quá 100 phần tử. Có bao nhiêu task, trong đó bao nhiêu task tính trực tiếp?

```java title="SplitPredict.java"
import java.util.concurrent.ForkJoinPool;
import java.util.concurrent.RecursiveTask;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.IntStream;

public class SplitPredict {
    static final AtomicInteger tasks = new AtomicInteger(), leaves = new AtomicInteger();

    static class Count extends RecursiveTask<Integer> {
        final int from, to;
        Count(int from, int to) { this.from = from; this.to = to; }

        @Override protected Integer compute() {
            tasks.incrementAndGet();
            if (to - from <= 100) {
                leaves.incrementAndGet();
                return to - from;
            }
            int mid = (from + to) >>> 1;
            Count left = new Count(from, mid), right = new Count(mid, to);
            left.fork();
            return right.compute() + left.join();
        }
    }

    public static void main(String[] args) {
        System.out.println(ForkJoinPool.commonPool().invoke(new Count(0, 1000)));          // (1)
        System.out.println(tasks + " task, " + leaves + " task tính trực tiếp");           // (2)
        System.out.println(IntStream.rangeClosed(1, 5).parallel().boxed().toList());       // (3)
        IntStream.rangeClosed(1, 5).parallel().forEachOrdered(x -> System.out.print(x + " ")); // (4)
        System.out.println();
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
1000
31 task, 16 task tính trực tiếp
[1, 2, 3, 4, 5]
1 2 3 4 5
```

- (2) 1000 → 500 → 250 → 125 → khoảng 62. Chia 4 lần được 16 phần, tổng cộng 1 + 2 + 4 + 8 + 16 = 31 task. Con số này không phụ thuộc số thread.
- (3) Chạy song song nhưng `toList()` vẫn giữ thứ tự.
- (4) `forEachOrdered` giữ thứ tự. Nếu đổi thành `forEach` thì thứ tự in không đoán trước được.
</details>

### 2. Sửa lỗi

Tổng tiền hàng cộng phí giao 100. Chạy tuần tự thì đúng, thêm `.parallel()` thì sai.

```java title="ParallelIdentity.java"
import java.util.stream.IntStream;

public class ParallelIdentity {
    public static void main(String[] args) {
        int total = IntStream.rangeClosed(1, 1000).parallel().reduce(100, Integer::sum);
        System.out.println(total == 500_600 ? "Đúng: 500600" : "Sai: phí giao bị cộng nhiều lần");
    }
}
```

<details>
<summary>Lời giải</summary>

Khi chạy song song, dữ liệu được chia thành nhiều phần và **mỗi phần** bắt đầu từ giá trị khởi đầu. Giá trị này phải là phần tử trung hòa: 0 với phép cộng, 1 với phép nhân. Phép gộp cũng phải có tính kết hợp, nên phép trừ không dùng được.

Trên máy chỉ có một nhân, bản sai có thể vẫn ra kết quả đúng.

```java
int total = 100 + IntStream.rangeClosed(1, 1000).parallel().reduce(0, Integer::sum);
```
</details>

### 3. Tự viết

Viết merge sort song song bằng `RecursiveAction`: đoạn ngắn thì dùng `Arrays.sort`, đoạn dài thì chia đôi.

```java title="ParallelMergeSort.java"
import java.util.Arrays;
import java.util.Random;
import java.util.concurrent.ForkJoinPool;
import java.util.concurrent.RecursiveAction;
import java.util.concurrent.atomic.AtomicInteger;

public class ParallelMergeSort {
    static final int THRESHOLD = 1000;
    static final AtomicInteger tasks = new AtomicInteger();

    /** Sắp xếp data[from, to). */
    static class SortTask extends RecursiveAction {
        final int[] data;
        final int from, to;
        SortTask(int[] data, int from, int to) { this.data = data; this.from = from; this.to = to; }

        @Override protected void compute() {
            tasks.incrementAndGet();
            // TODO
        }

        private void merge(int mid) {
            // TODO: trộn hai nửa đã sắp xếp
        }
    }

    static void sort(int[] data) { ForkJoinPool.commonPool().invoke(new SortTask(data, 0, data.length)); }

    static boolean sameAsJdk(int[] input) {
        int[] expected = input.clone(), actual = input.clone();
        Arrays.sort(expected);
        sort(actual);
        return Arrays.equals(expected, actual);
    }

    public static void main(String[] args) {
        Random random = new Random(1);
        check("mảng nhỏ", true, sameAsJdk(new int[]{3, 1, 2}));
        check("mảng rỗng", true, sameAsJdk(new int[0]));
        tasks.set(0);
        check("một triệu số", true, sameAsJdk(random.ints(1_000_000).toArray()));
        check("có chia thành nhiều task", true, tasks.get() > 100);
        check("nhiều số trùng nhau", true, sameAsJdk(random.ints(50_000, 0, 10).toArray()));
        check("độ dài lẻ", true, sameAsJdk(random.ints(12_345).toArray()));
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- `invokeAll(a, b)` chạy cả hai task và chờ cả hai xong.
- Chỉ cần chép nửa trái ra mảng tạm. Khi nửa trái hết thì phần còn lại của nửa phải đã ở đúng chỗ.
</details>

<details>
<summary>Lời giải</summary>

Hai task con làm trên hai đoạn không chồng lên nhau của cùng một mảng nên không cần khóa. `Arrays.parallelSort` trong JDK dùng cùng ý tưởng này.

```java
if (to - from <= THRESHOLD) {
    Arrays.sort(data, from, to);
    return;
}
int mid = (from + to) >>> 1;
invokeAll(new SortTask(data, from, mid), new SortTask(data, mid, to));
merge(mid);

int[] left = Arrays.copyOfRange(data, from, mid);
int i = 0, j = mid, k = from;
while (i < left.length) {
    if (j == to || left[i] <= data[j]) data[k++] = left[i++];
    else data[k++] = data[j++];
}
```
</details>

## Tóm tắt 30 giây

> `ForkJoinPool` chạy các bài toán chia để trị: chia việc lớn thành việc nhỏ (fork), rồi gộp kết quả (join), với `RecursiveTask` khi có kết quả và `RecursiveAction` khi không có. Mỗi thread có deque riêng, và thread hết việc sẽ đánh cắp việc từ thread khác (work stealing). Common pool dùng chung cho parallel stream và `CompletableFuture` không có executor, chỉ có khoảng số nhân CPU trừ 1 thread, nên không bao giờ chạy việc chờ IO trên đó.

## Nguồn tham khảo

- [Jenkov: Java ForkJoinPool](https://jenkov.com/tutorials/java-util-concurrent/java-fork-and-join-forkjoinpool.html)
