---
title: Garbage Collection
sidebar_label: Garbage Collection
description: GC roots và reachability, vòng tham chiếu, heap chia thế hệ (young, old), minor và full GC, stop-the-world, các bộ thu gom Serial, Parallel, G1, ZGC và cách đọc GC log.
tags: [jvm, memory, gc]
---

## Câu hỏi tự hỏi

- Garbage Collector xác định object nào là "rác" bằng cách nào? GC root là gì?
- Vòng tham chiếu (A trỏ B, B trỏ A) có bị thu hồi không?
- Heap chia thế hệ (young, old) để làm gì? Minor GC khác Full GC thế nào?
- Stop-the-world là gì? G1 và ZGC khác nhau ra sao?
- `System.gc()` có đảm bảo thu hồi bộ nhớ không?

## Bản chất: rác là object không còn truy cập được

Java không bắt bạn giải phóng bộ nhớ. JVM tự tìm và thu hồi object **không còn dùng tới**. Câu hỏi là "không còn dùng" được định nghĩa thế nào.

GC **không đếm số tham chiếu** (reference counting). Nó dùng **reachability** (khả năng truy cập được): bắt đầu từ một tập các điểm xuất phát gọi là **GC root**, đi theo mọi tham chiếu, và đánh dấu mọi object chạm tới được là **sống**. Object nào không được đánh dấu là **rác**.

**GC root** gồm:

- Biến cục bộ và tham số trong các stack frame của **các thread đang chạy**.
- Các **field `static`** của class đã nạp.
- Các tham chiếu từ code native (JNI).
- Bản thân các thread đang sống và các class loader.

```mermaid
flowchart LR
  R1["GC root:<br/>biến cục bộ"] --> A["A"]
  R2["GC root:<br/>biến static"] --> C["C"]
  A --> B["B"]
  C --> B
  X["X"] --> Y["Y"]
  Y --> X
  classDef dead fill:#fdd,stroke:#c00,stroke-dasharray: 4 3
  class X,Y dead
```

A, B, C sống vì có đường đi từ root. X và Y trỏ vào nhau nhưng **không có đường nào từ root tới**, nên cả hai là rác dù vẫn còn tham chiếu giữa chúng. Đây là lý do GC xử lý được vòng tham chiếu, điều mà reference counting không làm được.

```java title="ReachabilityDemo.java"
import java.lang.ref.WeakReference;

public class ReachabilityDemo {
    static class Node {
        Node other;
        final byte[] data = new byte[1024];
    }

    public static void main(String[] args) throws InterruptedException {
        Node a = new Node();
        Node b = new Node();
        a.other = b;                              // a và b trỏ vào nhau: một vòng tham chiếu
        b.other = a;

        // WeakReference không giữ object sống, chỉ để "theo dõi" nó
        WeakReference<Node> watch = new WeakReference<>(a);
        System.out.println("Còn truy cập được từ GC root (biến a)?  " + (watch.get() != null));

        a = null;                                 // cắt đường đi từ GC root tới cả hai object
        b = null;
        System.gc();                              // chỉ là gợi ý, nhưng HotSpot thường chạy
        Thread.sleep(200);

        System.out.println("Sau khi bỏ a, b và gọi System.gc():       " + (watch.get() != null ? "vẫn còn" : "đã bị thu hồi"));
    }
}
```

```text
Còn truy cập được từ GC root (biến a)?  true
Sau khi bỏ a, b và gọi System.gc():       đã bị thu hồi
```

`WeakReference` dùng ở đây chỉ để **quan sát** (bài [Memory leak và các loại reference](./04-memory-leak-va-reference.md) nói kỹ hơn). Hai object tham chiếu vòng nhau vẫn bị thu hồi khi không còn đường từ root.

## Heap chia thế hệ

Quan sát thực tế (gọi là **weak generational hypothesis**): **đa số object chết rất sớm**. Một object tạo ra trong request, dùng xong là bỏ. Chỉ số ít sống lâu, như cache hay singleton.

Vì vậy hầu hết GC chia heap thành các **thế hệ**, để dọn vùng chứa object trẻ thường xuyên và rẻ, còn vùng object già thì ít khi dọn.

```mermaid
flowchart LR
  N["new"] --> E
  subgraph Young["Young generation"]
    E["Eden"] -->|"sống sót<br/>minor GC"| S["Survivor<br/>S0 / S1"]
    S -->|"sống sót nhiều lần"| S
  end
  S -->|"đủ tuổi<br/>(promotion)"| O["Old generation"]
```

1. Object mới được cấp phát trong **Eden**.
2. Khi Eden đầy, JVM chạy **minor GC** (young GC): copy các object còn sống sang vùng **Survivor**, rồi xóa sạch Eden. Vì phần lớn object đã chết nên phần phải copy rất ít, và minor GC nhanh.
3. Object sống sót qua đủ nhiều lần minor GC (tuổi tối đa mặc định là 15) được **thăng cấp** (promote) lên **Old generation**.
4. Khi Old generation đầy dần, GC phải dọn nó. Việc này đắt hơn nhiều, vì Old thường lớn và đầy object sống.

| Tên gọi | Dọn vùng nào |
|---|---|
| **Minor GC** (young GC) | Chỉ Young |
| **Major GC** | Chỉ Old (tên gọi này không thống nhất giữa các tài liệu) |
| **Full GC** | Toàn bộ heap, thường kèm metaspace. Đắt nhất, nên tránh |

Với G1 (bộ thu gom mặc định), heap thật sự được chia thành nhiều **region** nhỏ bằng nhau, và mỗi region đóng vai trò Eden, Survivor hoặc Old tùy lúc. Các object rất lớn (từ nửa region trở lên) gọi là **humongous object** và được cấp phát riêng ngay vào Old. Mô hình "Young rồi Old" ở trên vẫn đúng về mặt khái niệm.

## Stop-the-world

Để duyệt đồ thị object an toàn, GC thường phải **dừng toàn bộ thread ứng dụng** trong một khoảng ngắn gọi là **stop-the-world (STW) pause**. Chương trình đứng hình trong lúc đó, nên thời gian dừng ảnh hưởng thẳng tới độ trễ (latency) của ứng dụng.

Các bộ thu gom hiện đại cố gắng làm phần lớn việc **song song với ứng dụng** (concurrent) để giảm STW. Cái bạn đánh đổi luôn là: **thông lượng** (throughput, ứng dụng làm được bao nhiêu việc), **độ trễ** (độ dài mỗi lần dừng) và **bộ nhớ** (heap cần thêm bao nhiêu).

## Các bộ thu gom trong HotSpot

| Bộ thu gom | Bật bằng | Phù hợp |
|---|---|---|
| **Serial** | `-XX:+UseSerialGC` | Heap nhỏ, máy 1 nhân, công cụ dòng lệnh. Một thread, dừng toàn bộ khi dọn |
| **Parallel** | `-XX:+UseParallelGC` | Ưu tiên thông lượng (batch job), chấp nhận dừng lâu hơn. Dọn bằng nhiều thread |
| **G1** | `-XX:+UseG1GC` (mặc định) | Cân bằng: chia heap thành region, cố gắng giữ thời gian dừng dưới mục tiêu `-XX:MaxGCPauseMillis` (mặc định 200 ms) |
| **ZGC** | `-XX:+UseZGC` | Độ trễ cực thấp (thường dưới 1 ms) với heap lớn. Từ Java 21 có bản **generational**: `-XX:+UseZGC -XX:+ZGenerational` |
| **Shenandoah** | `-XX:+UseShenandoahGC` | Độ trễ thấp, có trong các bản OpenJDK như Temurin, không có trong mọi bản build |

**Mặc định của JVM:** từ Java 9, G1 là bộ thu gom mặc định, nhưng chỉ khi máy có từ 2 CPU và khoảng 1,8 GB RAM trở lên. Máy hoặc container nhỏ hơn sẽ tự chọn **Serial**. Đây là lý do một container giới hạn 1 CPU có thể chạy với bộ thu gom khác máy dev của bạn.

## Quan sát GC bằng log

Thêm `-Xlog:gc` để JVM in mỗi lần GC. Thử với đoạn code tạo hàng chục triệu object ngắn hạn:

```java title="GcCountDemo.java"
import java.lang.management.GarbageCollectorMXBean;
import java.lang.management.ManagementFactory;

public class GcCountDemo {
    static long sink;                             // chống JIT bỏ mất vòng lặp

    public static void main(String[] args) {
        // Tạo rất nhiều object sống cực ngắn: vừa new xong là không ai dùng nữa
        for (int i = 0; i < 20_000_000; i++) {
            byte[] tmp = new byte[64];
            sink += tmp.length;
        }

        for (GarbageCollectorMXBean gc : ManagementFactory.getGarbageCollectorMXBeans()) {
            System.out.printf("%-24s chạy %d lần, tổng %d ms%n",
                    gc.getName(), gc.getCollectionCount(), gc.getCollectionTime());
        }
    }
}
```

Chạy `java -Xlog:gc -Xmx64m GcCountDemo.java` (heap nhỏ để GC xảy ra nhiều):

```text
[0.008s][info][gc] Using G1
[0.638s][info][gc] GC(0) Pause Young (Normal) (G1 Evacuation Pause) 23M->5M(64M) 7.809ms
[0.678s][info][gc] GC(1) Pause Young (Normal) (G1 Evacuation Pause) 32M->5M(64M) 7.904ms
G1 Young Generation      chạy 2 lần, tổng 15 ms
G1 Concurrent GC         chạy 0 lần, tổng 0 ms
G1 Old Generation        chạy 0 lần, tổng 0 ms
```

Cách đọc dòng `Pause Young ... 23M->5M(64M) 7.809ms`:

- `Pause Young`: một minor GC, có dừng ứng dụng.
- `23M->5M`: heap đang dùng **trước** GC là 23 MB, **sau** GC còn 5 MB. Tức 18 MB rác đã được dọn.
- `(64M)`: tổng dung lượng heap hiện có.
- `7.809ms`: thời gian ứng dụng bị dừng.

Chương trình này không giữ lại object nào, nên chỉ thấy toàn **young GC** và Old Generation chạy 0 lần. Số lần chạy cụ thể phụ thuộc vào máy và kích thước heap (nếu không đặt `-Xmx64m`, heap mặc định rất lớn nên có thể chỉ GC một lần).

## `System.gc()` và `finalize()`

- **`System.gc()` chỉ là gợi ý.** JVM có thể chạy full GC, hoặc bỏ qua. Trong code thật gần như không bao giờ nên gọi, vì full GC rất đắt và JVM thường biết thời điểm tốt hơn bạn. Có thể tắt hẳn bằng `-XX:+DisableExplicitGC`.
- **`finalize()` đã bị đánh dấu loại bỏ** (deprecated for removal từ Java 18): không biết khi nào chạy, có thể không chạy, và làm chậm GC. Dọn tài nguyên bằng `try-with-resources` (`AutoCloseable`), hoặc `Cleaner` nếu thật sự cần.

:::caution[Bẫy thường gặp]
- **"Java có GC nên không bao giờ rò rỉ bộ nhớ"** là sai. GC chỉ thu hồi object **không truy cập được**. Object bị quên trong một `static List` vẫn truy cập được, nên không bao giờ bị thu hồi (xem bài kế tiếp).
- **"Gán `null` cho biến để giúp GC"** hầu như không cần với biến cục bộ, vì khi method kết thúc frame đã bị bỏ. Nó chỉ có ý nghĩa với các field của cấu trúc sống lâu (như phần tử của một mảng dùng làm stack tự viết).
- **GC không chỉ chạy "khi heap đầy"**. Minor GC chạy khi Eden đầy, G1 còn chạy các pha concurrent theo ngưỡng, và `System.gc()` hay công cụ chẩn đoán cũng kích hoạt được.
- **Không có "GC tốt nhất"**. Chọn theo bài toán: batch ưu tiên throughput (Parallel), web service cân bằng (G1), yêu cầu độ trễ rất thấp (ZGC).
:::

## Tự kiểm tra

<details>
<summary>GC root là gì? Kể một vài loại.</summary>

Là các điểm xuất phát để GC tìm object còn sống: biến cục bộ và tham số trong stack của thread đang chạy, field `static`, tham chiếu từ code native (JNI), các thread đang sống. Object nào có đường tham chiếu từ một root là còn sống.
</details>

<details>
<summary>Hai object tham chiếu vòng nhau, không ai khác trỏ tới. Có bị thu hồi không?</summary>

Có. GC dùng reachability thay vì đếm tham chiếu. Không có đường đi từ GC root tới hai object đó nên cả hai là rác, dù chúng vẫn trỏ vào nhau.
</details>

<details>
<summary>Tại sao heap chia thành young và old generation?</summary>

Vì đa số object chết rất sớm. Dọn riêng vùng young nhỏ, ít object sống thì rất nhanh và rẻ. Object sống lâu được chuyển sang old, nơi ít bị dọn hơn. Cách này nhanh hơn nhiều so với dọn toàn bộ heap mỗi lần.
</details>

<details>
<summary>Một ứng dụng web bị đứng hình vài giây định kỳ. Bạn nghi ngờ GC, làm gì đầu tiên?</summary>

Bật GC log (`-Xlog:gc*`) và xem thời gian các lần `Pause` có trùng với lúc đứng hình không, và có phải **Full GC** không. Nếu pause dài, xem heap sau GC có còn cao không (dấu hiệu rò rỉ hoặc heap quá nhỏ), rồi cân nhắc đổi bộ thu gom (G1, ZGC) hoặc chỉnh kích thước heap.
</details>

## Thực hành

### 1. Đoán kết quả

Sau `System.gc()`, những object nào còn sống? Các `WeakReference` chỉ để theo dõi, không giữ object lại.

```java title="WhoSurvives.java"
import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.List;

public class WhoSurvives {
    static class Node { Node next; }
    static Node root;
    static List<Node> list = new ArrayList<>();
    static Runnable task;

    static List<WeakReference<Node>> setup() {
        Node a = new Node(), b = new Node(), c = new Node(), d = new Node(), e = new Node();
        root = a;
        a.next = b;             // root → a → b
        c.next = b;             // c → b, không ai trỏ tới c
        list.add(d);
        list = new ArrayList<>();
        task = () -> System.out.println(e.next);
        return List.of(new WeakReference<>(a), new WeakReference<>(b), new WeakReference<>(c),
                new WeakReference<>(d), new WeakReference<>(e));
    }

    public static void main(String[] args) throws InterruptedException {
        List<WeakReference<Node>> refs = setup();
        System.gc();
        Thread.sleep(200);
        for (int i = 0; i < refs.size(); i++) {
            System.out.println("abcde".charAt(i) + ": " + (refs.get(i).get() != null ? "còn sống" : "đã thu hồi"));
        }
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
a: còn sống
b: còn sống
c: đã thu hồi
d: đã thu hồi
e: còn sống
```

- `a` và `b`: đi được từ biến `static root`, là một GC root.
- `c`: trỏ tới `b`, nhưng không ai trỏ tới `c`. Điều quan trọng là **có ai trỏ tới nó**, không phải nó trỏ tới ai.
- `d`: list cũ bị thay bằng list mới, nên list cũ và `d` bên trong đều thành rác.
- `e`: lambda có dùng `e` nên giữ nó. Biến `static task` giữ lambda.
</details>

### 2. Sửa lỗi

Chương trình xử lý hai bước, mỗi bước cần 40 MB, không dùng lại dữ liệu của bước trước. Chạy bằng `java -Xmx64m TwoSteps.java` thì hết bộ nhớ ở bước 2.

```java title="TwoSteps.java"
public class TwoSteps {
    static final int SIZE = 40 * 1024 * 1024;
    static byte[] input;

    static int step1() {
        input = new byte[SIZE];
        input[0] = 7;
        return input[0];
    }

    static int step2(int seed) {
        byte[] output = new byte[SIZE];
        output[0] = (byte) (seed + 1);
        return output[0];
    }

    public static void main(String[] args) {
        int a = step1();
        System.out.println("Bước 1 xong: " + a);
        System.out.println("Bước 2 xong: " + step2(a));
    }
}
```

<details>
<summary>Lời giải</summary>

Biến `static` là GC root, nên mảng 40 MB của bước 1 vẫn được giữ khi bước 2 chạy. Đổi thành biến cục bộ thì GC thu hồi được ngay khi `step1` kết thúc. Quy tắc chung: để biến ở phạm vi nhỏ nhất có thể.

```java
static int step1() {
    byte[] input = new byte[SIZE];    // biến cục bộ: hết method là thành rác
    input[0] = 7;
    return input[0];
}
```
</details>

### 3. Tự viết

Ngăn xếp này hoạt động đúng nhưng giữ lại object đã lấy ra. Viết lại `pop` để object lấy ra có thể được thu hồi, và ném `IllegalStateException` khi rỗng.

```java title="LeakyStack.java"
import java.lang.ref.WeakReference;
import java.util.Arrays;

public class LeakyStack {
    private Object[] items = new Object[4];
    private int size = 0;

    void push(Object o) {
        if (size == items.length) items = Arrays.copyOf(items, size * 2);
        items[size++] = o;
    }

    Object pop() {
        return items[--size];    // TODO: items vẫn giữ object vừa lấy ra
    }

    static boolean collected(LeakyStack stack) throws InterruptedException {
        stack.push(new byte[1024]);
        WeakReference<Object> watch = new WeakReference<>(stack.pop());
        System.gc();
        Thread.sleep(200);
        return watch.get() == null;
    }

    static String popEmpty() {
        try {
            new LeakyStack().pop();
            return "không lỗi";
        } catch (RuntimeException e) {
            return e.getClass().getSimpleName();
        }
    }

    public static void main(String[] args) throws InterruptedException {
        LeakyStack s = new LeakyStack();
        for (int i = 1; i <= 6; i++) s.push(i);
        check("vào sau ra trước", 6, s.pop());
        check("phần tử kế tiếp", 5, s.pop());
        check("object lấy ra được GC thu hồi", true, collected(s));
        check("pop khi rỗng", "IllegalStateException", popEmpty());
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- Sau khi giảm `size`, ô `items[size]` vẫn trỏ tới object. Ai là người cắt tham chiếu đó?
</details>

<details>
<summary>Lời giải</summary>

Đây là trường hợp hiếm hoi nên gán `null` bằng tay. GC không biết phần mảng từ `size` trở đi là "không dùng nữa", chỉ bạn biết. `ArrayList.remove` cũng làm đúng việc này.

```java
if (size == 0) throw new IllegalStateException("Ngăn xếp rỗng");
Object top = items[--size];
items[size] = null;      // cắt tham chiếu cũ
return top;
```
</details>

## Tóm tắt 30 giây

> GC xác định rác bằng reachability: object nào không có đường đi từ GC root (biến cục bộ trong stack, field static, JNI) là rác, kể cả khi chúng tham chiếu vòng nhau. Heap chia thế hệ vì đa số object chết sớm: minor GC dọn nhanh vùng young, object sống lâu được thăng lên old, và full GC dọn toàn bộ là đắt nhất. GC có thể gây stop-the-world. Java 21 mặc định dùng G1, còn ZGC dành cho yêu cầu độ trễ cực thấp. `System.gc()` chỉ là gợi ý, và GC không ngăn được rò rỉ khi object vẫn còn bị tham chiếu.

## Nguồn tham khảo

- [HotSpot Virtual Machine Garbage Collection Tuning Guide (Java 21)](https://docs.oracle.com/en/java/javase/21/gctuning/)
- [JEP 439: Generational ZGC](https://openjdk.org/jeps/439)
- [JEP 421: Deprecate Finalization for Removal](https://openjdk.org/jeps/421)
