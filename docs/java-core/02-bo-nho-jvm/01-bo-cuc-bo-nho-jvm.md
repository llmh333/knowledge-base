---
title: Bố cục bộ nhớ của JVM
sidebar_label: Bố cục bộ nhớ JVM
description: Các vùng nhớ của JVM (stack, heap, metaspace, code cache, direct memory), cái gì nằm ở đâu, kích thước một object và các tham số -Xms, -Xmx, -Xss.
tags: [jvm, memory]
---

## Câu hỏi tự hỏi

- JVM chia bộ nhớ thành những vùng nào? Vùng nào dùng chung giữa các thread, vùng nào riêng?
- Stack và heap khác nhau thế nào? Biến `static` và string literal nằm ở đâu?
- Metaspace là gì? Khác gì PermGen?
- Một process Java dùng nhiều bộ nhớ hơn `-Xmx`, tại sao?

## Bản đồ các vùng nhớ

JVM không dùng bộ nhớ thành một khối. Nó chia thành nhiều vùng, mỗi vùng có vai trò và giới hạn riêng. Điểm cần nhớ đầu tiên là vùng nào **riêng của từng thread** và vùng nào **dùng chung**.

```mermaid
flowchart TB
  subgraph PerThread["Riêng của mỗi thread"]
    direction LR
    PC["Program Counter<br/>lệnh đang chạy"]
    ST["JVM Stack<br/>các stack frame"]
    NS["Native Method Stack"]
  end
  subgraph Shared["Dùng chung mọi thread"]
    direction LR
    H["Heap<br/>object, mảng"]
    M["Metaspace<br/>thông tin về class"]
    CC["Code Cache<br/>mã máy do JIT sinh ra"]
  end
  subgraph Off["Ngoài JVM, trong process"]
    DM["Direct memory<br/>ByteBuffer.allocateDirect"]
  end
```

| Vùng | Chia sẻ | Chứa gì | Khi hết |
|---|---|---|---|
| **Program Counter** | Riêng từng thread | Địa chỉ lệnh bytecode đang chạy | Không bao giờ lỗi |
| **JVM Stack** | Riêng từng thread | Các **stack frame**: biến cục bộ, tham số, kết quả tạm của mỗi lần gọi method | `StackOverflowError` |
| **Native Method Stack** | Riêng từng thread | Stack cho method `native` (HotSpot dùng chung với JVM Stack) | `StackOverflowError` |
| **Heap** | Chung | **Mọi object và mảng**, kể cả field của chúng | `OutOfMemoryError: Java heap space` |
| **Metaspace** | Chung | Thông tin về class: tên, method, bytecode, constant pool | `OutOfMemoryError: Metaspace` |
| **Code Cache** | Chung | Mã máy mà JIT đã biên dịch từ bytecode nóng | JVM ngừng biên dịch, chương trình chậm đi |
| **Direct memory** | Chung | Bộ nhớ ngoài heap, dùng bởi NIO (`ByteBuffer.allocateDirect`) | `OutOfMemoryError: Direct buffer memory` |

Heap dùng chung nên là nơi duy nhất cần quan tâm khi viết đa luồng, như bài [Java Memory Model](../08-concurrency/03-java-memory-model.md) đã nói.

## Cái gì nằm ở đâu?

```java title="WhereDoesItLive.java"
public class WhereDoesItLive {
    static int counter = 0;                       // (1)
    private final String name;                    // (2)
    private int age;                              // (3)

    WhereDoesItLive(String name, int age) {
        this.name = name;
        this.age = age;
    }

    public static void main(String[] args) {
        int local = 5;                            // (4)
        WhereDoesItLive p = new WhereDoesItLive("An", 25);   // (5)
        int[] numbers = {1, 2, 3};                // (6)
        String s = "xin chào";                    // (7)
    }
}
```

| Thứ | Nằm ở đâu |
|---|---|
| (1) Field `static` | **Heap**, bên trong object `Class` của `WhereDoesItLive` |
| (2), (3) Field của object | **Heap**, nằm trong chính object `p` |
| (4) `local` (biến cục bộ kiểu nguyên thủy) | **Stack**, trong frame của `main` |
| (5) Biến `p` | **Stack**, chỉ chứa địa chỉ |
| (5) Object do `new` tạo ra | **Heap** |
| (6) Mảng `numbers` | Biến `numbers` trên stack, **mảng nằm trên heap** |
| (7) Literal `"xin chào"` | Biến `s` trên stack, object `String` nằm trong **String pool** (một phần của heap) |
| Định nghĩa class `WhereDoesItLive`, bytecode của các method | **Metaspace** |

Quy tắc ngắn gọn: **biến cục bộ ở stack, mọi object ở heap, thông tin về class ở metaspace**. Biến tham chiếu cục bộ ở stack, còn field tham chiếu nằm trong object nên ở heap.

:::caution[Bẫy thường gặp]
- **"Biến static nằm ở metaspace/PermGen"** là câu trả lời đã cũ. Từ Java 7, biến `static` nằm trên **heap**. Metaspace chỉ giữ *thông tin về class*.
- **"Object nằm trên heap, tham chiếu nằm trên stack"** chỉ đúng với biến cục bộ. Field kiểu tham chiếu nằm trong object nên ở heap cùng object đó.
- **Mảng `int[]` cũng là object**, nên luôn nằm trên heap, dù phần tử là kiểu nguyên thủy.
:::

:::note[Góc senior: mô hình này là khái niệm, không phải luật tuyệt đối]
JIT có kỹ thuật **escape analysis**: nếu chứng minh được một object không "thoát" khỏi method, nó có thể không cấp phát trên heap mà tách thành các biến thường (scalar replacement). Vì vậy `new` không phải lúc nào cũng tốn một lần cấp phát heap. Bạn không điều khiển được việc này, nên khi giải thích cứ dùng mô hình "object ở heap".
:::

## Heap

Heap là vùng lớn nhất, nơi Garbage Collector hoạt động (xem bài [Garbage Collection](./03-garbage-collection.md)). Hai tham số quan trọng nhất của JVM nằm ở đây:

| Tham số | Ý nghĩa | Mặc định |
|---|---|---|
| `-Xms` | Kích thước heap **ban đầu** | 1/64 RAM vật lý |
| `-Xmx` | Kích thước heap **tối đa** | 1/4 RAM vật lý |

Server thường đặt `-Xms` bằng `-Xmx` để heap không phải co giãn lúc chạy.

## Metaspace

Mỗi class được nạp (xem bài [Class loading](../11-reflection/03-class-loading.md)) cần một chỗ để lưu cấu trúc của nó. Chỗ đó là **metaspace**.

- Trước Java 8, vùng này là **PermGen**, nằm trong heap và có kích thước cố định, nên hay gặp `OutOfMemoryError: PermGen space`.
- Từ Java 8, PermGen bị bỏ, thay bằng **Metaspace** dùng **bộ nhớ native** của hệ điều hành. Mặc định nó **tự giãn** cho tới khi hết RAM, giới hạn bằng `-XX:MaxMetaspaceSize` nếu muốn.

Metaspace đầy thường là dấu hiệu **rò rỉ class loader**, hoặc ứng dụng sinh quá nhiều class lúc chạy (dynamic proxy, bytecode generation). Xem thêm bài [Dynamic proxy](../11-reflection/02-dynamic-proxy.md).

## Stack và kích thước thread

Mỗi thread có một stack riêng, kích thước đặt bằng `-Xss` (thường là 1 MB trên Linux và Windows 64-bit). Nội dung của stack là chủ đề của bài [Stack và stack frame](./02-stack-va-stack-frame.md).

## Một object chiếm bao nhiêu bộ nhớ?

Trên HotSpot 64-bit (Java 21) với cấu hình mặc định, một object gồm:

- **Object header**: 12 byte (mark word chứa hash, trạng thái khóa, tuổi GC, cộng con trỏ tới class).
- **Các field**.
- **Padding**: kích thước luôn được làm tròn lên bội số của 8 byte.

Một tham chiếu mặc định chỉ tốn **4 byte** nhờ *compressed oops*, miễn là heap dưới khoảng 32 GB.

| Thứ | Kích thước xấp xỉ |
|---|---|
| `new Object()` | 16 byte |
| `Integer` (12 header + 4 giá trị) | 16 byte |
| `Long` (12 header + 4 padding + 8 giá trị) | 24 byte |
| `int[1000]` | khoảng 4 KB (16 byte đầu mảng + 4 byte mỗi phần tử) |

Điều này giải thích vì sao `List<Integer>` **tốn bộ nhớ hơn nhiều** `int[]`. Mỗi phần tử tốn 4 byte tham chiếu cộng 16 byte của object `Integer`, tức khoảng **5 lần** `int` thường, chưa kể các object `Integer` nằm rải rác nên cache CPU kém hiệu quả. Đây là lý do có các thư viện collection nguyên thủy, và vì sao bài [Biến và kiểu dữ liệu](../01-nen-tang/02-bien-kieu-du-lieu.md) khuyên cẩn thận với boxing trong vòng lặp lớn.

## Quan sát bộ nhớ ngay trong code

```java title="MemoryAreasDemo.java"
import java.lang.management.ManagementFactory;
import java.lang.management.MemoryMXBean;
import java.lang.management.MemoryPoolMXBean;

public class MemoryAreasDemo {
    private static final long MB = 1024 * 1024;

    public static void main(String[] args) {
        Runtime rt = Runtime.getRuntime();
        System.out.println("Heap tối đa (-Xmx)    : " + rt.maxMemory() / MB + " MB");
        System.out.println("Heap JVM đã xin từ OS : " + rt.totalMemory() / MB + " MB");
        System.out.println("Trong đó còn trống    : " + rt.freeMemory() / MB + " MB");

        MemoryMXBean mx = ManagementFactory.getMemoryMXBean();
        System.out.println("Heap đang dùng        : " + mx.getHeapMemoryUsage().getUsed() / MB + " MB");
        System.out.println("Non-heap đang dùng    : " + mx.getNonHeapMemoryUsage().getUsed() / MB + " MB");

        System.out.println();
        System.out.println("Các vùng nhớ (memory pool) của JVM:");
        for (MemoryPoolMXBean pool : ManagementFactory.getMemoryPoolMXBeans()) {
            System.out.printf("  %-8s %s%n", pool.getType(), pool.getName());
        }
    }
}
```

Kết quả trên một máy 32 GB RAM với Java 21 (con số của bạn sẽ khác):

```text
Heap tối đa (-Xmx)    : 8152 MB
Heap JVM đã xin từ OS : 512 MB
Trong đó còn trống    : 504 MB
Heap đang dùng        : 5 MB
Non-heap đang dùng    : 15 MB

Các vùng nhớ (memory pool) của JVM:
  Non-heap memory CodeHeap 'non-nmethods'
  Non-heap memory Metaspace
  Non-heap memory CodeHeap 'profiled nmethods'
  Non-heap memory Compressed Class Space
  Heap memory G1 Eden Space
  Heap memory G1 Old Gen
  Heap memory G1 Survivor Space
  Non-heap memory CodeHeap 'non-profiled nmethods'
```

Heap tối đa là 8152 MB, đúng bằng khoảng 1/4 RAM. Thử chạy lại với `java -Xmx64m MemoryAreasDemo.java` để thấy dòng đầu đổi thành 64 MB. Các vùng `CodeHeap` là Code Cache, còn `G1 Eden/Survivor/Old` là các vùng con của heap (bài Garbage Collection sẽ nói).

:::caution[Process dùng nhiều hơn -Xmx]
`-Xmx` chỉ giới hạn **heap**. Bộ nhớ thật của process Java còn gồm metaspace, code cache, stack của mọi thread (mỗi thread tối thiểu khoảng 1 MB), direct memory và bộ nhớ của chính JVM. Một ứng dụng đặt `-Xmx512m` hoàn toàn có thể ăn 800 MB RAM.

Hệ quả thực tế: trong Docker/Kubernetes, đặt `-Xmx` bằng đúng giới hạn bộ nhớ của container sẽ làm container bị hệ điều hành **giết (OOMKilled)** dù heap chưa đầy. Nên để heap chỉ chiếm khoảng 50 đến 75% giới hạn, ví dụ dùng `-XX:MaxRAMPercentage=70`.
:::

## Tự kiểm tra

<details>
<summary>Biến static, object, biến cục bộ, bytecode của method: mỗi thứ nằm ở vùng nào?</summary>

Biến `static` nằm trên **heap** (trong object `Class`). Object nằm trên **heap**. Biến cục bộ nằm trên **stack** (kiểu tham chiếu thì chỉ giữ địa chỉ, object thật vẫn ở heap). Bytecode của method và cấu trúc class nằm ở **metaspace**.
</details>

<details>
<summary>PermGen và Metaspace khác nhau thế nào?</summary>

PermGen nằm trong heap JVM, kích thước cố định nên dễ đầy. Metaspace (từ Java 8) dùng bộ nhớ native của hệ điều hành và mặc định tự giãn. Metaspace đầy thường do rò rỉ class loader hoặc sinh class động quá nhiều.
</details>

<details>
<summary>Tại sao container Java bị OOMKilled dù heap chưa đầy?</summary>

Vì giới hạn của container áp dụng cho **toàn bộ process**, không riêng heap. Metaspace, code cache, stack các thread và direct memory đều tính vào. Phải để lại chỗ cho các vùng này khi chọn `-Xmx`.
</details>

<details>
<summary>Tại sao List&lt;Integer&gt; tốn bộ nhớ hơn int[] nhiều lần?</summary>

Mỗi phần tử `List<Integer>` là một tham chiếu (4 byte) trỏ tới một object `Integer` (16 byte), còn `int[]` chỉ lưu thẳng 4 byte mỗi phần tử. Ngoài ra object `Integer` nằm rải rác trên heap nên truy cập chậm hơn.
</details>

## Thực hành

### 1. Đoán kết quả

Sau mỗi dòng in, có bao nhiêu object `Box` đã được tạo trên heap?

```java title="BoxCount.java"
public class BoxCount {
    static class Box {
        static int created = 0;
        Box inner;
        Box() { created++; }
    }

    static void fill(Box[] arr) {
        for (int i = 0; i < arr.length; i++) arr[i] = new Box();
    }

    public static void main(String[] args) {
        Box[] shelf = new Box[3];
        System.out.println(Box.created);        // (1)
        Box a = new Box();
        Box b = a;
        System.out.println(Box.created);        // (2)
        a.inner = new Box();
        System.out.println(b.inner == null);    // (3)
        fill(shelf);
        shelf[0] = shelf[1];
        System.out.println(Box.created);        // (4)
        System.out.println(shelf[0] == shelf[1]); // (5)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
0
1
false
5
true
```

- (1) `new Box[3]` chỉ tạo **một** object mảng chứa 3 tham chiếu `null`, chưa có `Box` nào.
- (2) `b = a` chép địa chỉ từ ô nhớ này sang ô nhớ khác trên stack, không tạo object.
- (3) `a` và `b` cùng trỏ một object, nên `b.inner` chính là `a.inner`.
- (4) Thêm 1 object `inner` và 3 object trong `fill`: 2 + 3 = 5. Gán `shelf[0] = shelf[1]` không tạo thêm gì.
</details>

### 2. Sửa lỗi

Chương trình giữ 10 triệu điểm số và hết bộ nhớ khi chạy bằng `java -Xmx64m Scores.java`. Sửa để chạy được với đúng giới hạn đó.

```java title="Scores.java"
import java.util.ArrayList;
import java.util.List;

public class Scores {
    public static void main(String[] args) {
        int n = 10_000_000;
        long sum = 0;
        List<Integer> scores = new ArrayList<>();
        for (int i = 0; i < n; i++) scores.add(i);
        for (Integer s : scores) sum += s;
        System.out.println("Tổng: " + sum);
    }
}
```

<details>
<summary>Lời giải</summary>

Mỗi phần tử của `List<Integer>` tốn khoảng 20 byte: 4 byte tham chiếu và 16 byte cho object `Integer`. 10 triệu phần tử cần khoảng 200 MB. Mảng `int[]` chỉ tốn 4 byte mỗi phần tử, tổng cộng khoảng 40 MB.

```java
int[] scores = new int[n];
for (int i = 0; i < n; i++) scores[i] = i;
for (int s : scores) sum += s;
```
</details>

### 3. Tự viết

Viết hàm ước lượng kích thước một mảng trên heap. Với JVM 64 bit mặc định: phần đầu 16 byte, cộng dữ liệu, rồi làm tròn lên bội số của 8.

```java title="ArraySize.java"
public class ArraySize {
    static long arrayBytes(int elementSize, int length) {
        return 0;    // TODO
    }

    public static void main(String[] args) {
        check("int[0]", 16L, arrayBytes(4, 0));
        check("int[1]", 24L, arrayBytes(4, 1));
        check("int[2]", 24L, arrayBytes(4, 2));
        check("byte[9]", 32L, arrayBytes(1, 9));
        check("long[1_000_000]", 8_000_016L, arrayBytes(8, 1_000_000));
        check("long[1 tỷ] không bị tràn số", 8_000_000_016L, arrayBytes(8, 1_000_000_000));
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- Làm tròn lên bội số của 8: cộng 7, chia nguyên cho 8, nhân lại với 8.
- Coi chừng `elementSize * length` tràn `int`.
</details>

<details>
<summary>Lời giải</summary>

`int[1]` tốn 24 byte để chứa 4 byte dữ liệu. Vì vậy nhiều mảng nhỏ tốn bộ nhớ hơn hẳn một mảng lớn.

```java
long raw = 16 + (long) elementSize * length;
return (raw + 7) / 8 * 8;
```
</details>

## Tóm tắt 30 giây

> JVM chia bộ nhớ thành vùng riêng của mỗi thread (program counter, stack, native stack) và vùng chung (heap, metaspace, code cache), cộng với direct memory ngoài heap. Biến cục bộ ở stack, mọi object và biến static ở heap, thông tin về class ở metaspace (dùng bộ nhớ native, thay PermGen từ Java 8). `-Xms` và `-Xmx` chỉ điều khiển heap, còn process thật dùng nhiều hơn, nên trong container phải chừa chỗ cho các vùng còn lại.

## Nguồn tham khảo

- [Java Virtual Machine Specification SE 21, mục 2.5: Run-Time Data Areas](https://docs.oracle.com/javase/specs/jvms/se21/html/jvms-2.html#jvms-2.5)
- [JEP 122: Remove the Permanent Generation](https://openjdk.org/jeps/122)
