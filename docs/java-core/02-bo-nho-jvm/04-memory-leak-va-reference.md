---
title: Memory leak, các loại reference và OutOfMemoryError
sidebar_label: Memory leak và reference
description: Rò rỉ bộ nhớ trong Java là gì, các nguyên nhân phổ biến, strong, soft, weak, phantom reference, các loại OutOfMemoryError và cách điều tra bằng heap dump.
tags: [jvm, memory]
---

## Câu hỏi tự hỏi

- Java có GC thì còn memory leak không? Cho ví dụ.
- Strong, soft, weak, phantom reference khác nhau thế nào? Dùng khi nào?
- `WeakHashMap` hoạt động ra sao?
- Có những loại `OutOfMemoryError` nào? Mỗi loại nghĩa là gì?
- Ứng dụng chạy lâu rồi hết bộ nhớ, bạn điều tra thế nào?

## Bản chất: rò rỉ là object còn truy cập được nhưng không còn dùng

Bài trước đã nói GC chỉ thu hồi object **không truy cập được từ GC root**. Vì vậy trong Java, **memory leak là object mà chương trình đã không cần nữa, nhưng vẫn còn một đường tham chiếu từ GC root tới nó**. GC không thể đoán ý định của bạn, nên giữ lại.

```mermaid
flowchart LR
  R["GC root:<br/>biến static CACHE"] --> L["ArrayList"]
  L --> O1["object đã hết dùng"]
  L --> O2["object đã hết dùng"]
  L --> O3["object đang dùng"]
```

Dấu hiệu điển hình: heap tăng dần theo thời gian, và **sau mỗi lần GC, mức heap còn lại cũng cao hơn lần trước**. Cuối cùng là `OutOfMemoryError`.

```java title="LeakDemo.java"
import java.util.ArrayList;
import java.util.List;

public class LeakDemo {
    // Biến static sống suốt đời chương trình: mọi thứ nó trỏ tới đều không bao giờ bị thu hồi
    private static final List<byte[]> CACHE = new ArrayList<>();

    public static void main(String[] args) {
        try {
            while (true) {
                CACHE.add(new byte[1024 * 1024]);     // 1 MB mỗi lần, không bao giờ xóa
            }
        } catch (OutOfMemoryError e) {
            int size = CACHE.size();
            CACHE.clear();                            // giải phóng chỗ để còn in được
            System.out.println("OutOfMemoryError: " + e.getMessage());
            System.out.println("Đã giữ được " + size + " MB trước khi hết bộ nhớ");
        }
    }
}
```

Chạy `java -Xmx32m LeakDemo.java`:

```text
OutOfMemoryError: Java heap space
Đã giữ được 14 MB trước khi hết bộ nhớ
```

Heap tối đa 32 MB nhưng chỉ giữ được khoảng 14 MB mảng. Một phần heap bị các vùng khác và việc cấp phát object lớn chiếm mất, nên con số không bằng đúng `-Xmx`.

## Nguyên nhân phổ biến

| Nguyên nhân | Vì sao rò rỉ | Cách tránh |
|---|---|---|
| **Collection `static` hoặc cache không giới hạn** | Biến static là GC root, phần tử thêm vào mà không ai xóa | Giới hạn kích thước, có chính sách hết hạn (Caffeine, `LinkedHashMap` kiểu LRU) |
| **Listener, callback không hủy đăng ký** | Nguồn sự kiện giữ tham chiếu tới listener (và mọi thứ listener trỏ tới) | Luôn có cặp đăng ký và hủy đăng ký |
| **`ThreadLocal` trong thread pool** | Thread trong pool sống mãi, giá trị `ThreadLocal` sống cùng thread | Gọi `remove()` trong `finally` (xem bài [ThreadLocal](../08-concurrency/05-threadlocal.md)) |
| **Tài nguyên không đóng** (connection, stream) | Object Java có thể bị thu hồi nhưng phần tài nguyên native phía sau thì không | `try-with-resources` |
| **Inner class không static** | Nó âm thầm giữ tham chiếu tới object bên ngoài, kéo theo cả object đó | Dùng `static` nested class, hoặc lambda không bắt `this` |
| **Key thay đổi được trong `HashMap`/`HashSet`** | `hashCode` đổi sau khi đưa vào, không tìm lại hay xóa được entry nữa (xem bài [equals và hashCode](../06-collections/06-equals-hashcode.md)) | Dùng key bất biến |
| **Rò rỉ class loader** | Một object của web app cũ còn bị giữ, cả class loader và mọi class của nó không được dỡ (xem bài [Class loading](../11-reflection/03-class-loading.md)) | Dọn thread, driver, `ThreadLocal` khi dừng ứng dụng |

:::caution[Bẫy thường gặp]
- **Rò rỉ trong Java là chuyện logic**, không phải quên `free()` như C/C++. Câu trả lời tốt là "GC không bao giờ thu hồi object còn tham chiếu được, nên cái nguy hiểm là tham chiếu bị quên".
- **Cache chính là rò rỉ có kiểm soát**: nó cố ý giữ object. Cache không có giới hạn thì thành rò rỉ thật.
- **Heap đầy chưa chắc là rò rỉ.** Có thể heap đơn giản là nhỏ so với tải. Phân biệt bằng cách nhìn mức heap **sau GC** theo thời gian: dốc lên liên tục là rò rỉ, đi ngang là chỉ cần heap lớn hơn.
:::

## Bốn loại reference

Ngoài tham chiếu thông thường, Java cho bạn điều khiển **mức độ "giữ" object** qua package `java.lang.ref`:

| Loại | Cách tạo | GC thu hồi khi nào | Dùng để |
|---|---|---|---|
| **Strong** | Gán bình thường: `Object o = new Object()` | **Không bao giờ** khi còn tham chiếu | Mọi code thông thường |
| **Soft** | `new SoftReference<>(obj)` | Khi JVM **sắp hết bộ nhớ** | Cache nhạy với bộ nhớ |
| **Weak** | `new WeakReference<>(obj)` | **Ở lần GC kế tiếp** nếu không còn strong reference | Map/metadata gắn với vòng đời object khác, `WeakHashMap` |
| **Phantom** | `new PhantomReference<>(obj, queue)` | Sau khi object đã bị thu hồi, báo qua `ReferenceQueue` | Dọn tài nguyên sau khi object chết (cơ chế đứng sau `Cleaner`) |

Một object chỉ bị thu hồi khi **không còn strong reference nào**. Soft và weak không ngăn điều đó, chỉ khác nhau về mức "sẵn sàng" bị lấy đi.

### `WeakHashMap`

`WeakHashMap` giữ **key** bằng weak reference. Khi key không còn được ai khác giữ (strong), entry tự biến mất khỏi map. Với `HashMap` thường thì entry giữ key mãi mãi.

```java title="WeakMapDemo.java"
import java.lang.ref.SoftReference;
import java.util.HashMap;
import java.util.Map;
import java.util.WeakHashMap;

public class WeakMapDemo {
    public static void main(String[] args) throws InterruptedException {
        Map<Object, String> strong = new HashMap<>();
        Map<Object, String> weak = new WeakHashMap<>();

        Object k1 = new Object();
        Object k2 = new Object();
        strong.put(k1, "dữ liệu gắn với k1");
        weak.put(k2, "dữ liệu gắn với k2");

        k1 = null;                                // bên ngoài không còn ai giữ key
        k2 = null;
        System.gc();
        Thread.sleep(200);

        System.out.println("HashMap     còn " + strong.size() + " entry (map giữ key bằng strong reference)");
        System.out.println("WeakHashMap còn " + weak.size() + " entry (key chỉ bị giữ yếu nên đã bị thu hồi)");

        // SoftReference: bị thu hồi khi JVM thiếu bộ nhớ, hợp cho cache
        SoftReference<byte[]> cached = new SoftReference<>(new byte[1024]);
        System.out.println("SoftReference sau System.gc() khi còn nhiều bộ nhớ: "
                + (cached.get() != null ? "vẫn còn" : "đã mất"));
    }
}
```

```text
HashMap     còn 1 entry (map giữ key bằng strong reference)
WeakHashMap còn 0 entry (key chỉ bị giữ yếu nên đã bị thu hồi)
SoftReference sau System.gc() khi còn nhiều bộ nhớ: vẫn còn
```

:::note[Góc senior: WeakHashMap có bẫy riêng]
- Chỉ **key** được giữ yếu. Nếu **value** có tham chiếu ngược tới chính key thì key vẫn được giữ (qua value), và entry không bao giờ biến mất.
- Không dùng `String` literal hoặc giá trị được cache như `Integer` nhỏ làm key. Chúng luôn có strong reference ở đâu đó (String pool, Integer cache) nên không bao giờ bị dọn.
- Với cache thực tế, nên dùng thư viện như Caffeine hơn là tự dựa vào `SoftReference`, vì hành vi của soft reference khó dự đoán giữa các bản JVM.
:::

## Các loại OutOfMemoryError

`OutOfMemoryError` không phải một lỗi, mà là **một họ lỗi**. Câu thông báo sau dấu hai chấm cho biết vùng nhớ nào hết.

| Thông báo | Nghĩa là | Hướng xử lý |
|---|---|---|
| `Java heap space` | Heap đầy, GC không dọn đủ | Tìm rò rỉ (heap dump), hoặc tăng `-Xmx` nếu tải thật sự lớn |
| `GC overhead limit exceeded` | JVM tốn gần hết thời gian cho GC mà dọn được rất ít | Cùng nguyên nhân với heap space |
| `Metaspace` | Quá nhiều class được nạp | Tìm rò rỉ class loader, sinh class động; tạm thời tăng `-XX:MaxMetaspaceSize` |
| `unable to create native thread` | Không tạo thêm được thread (hết RAM native hoặc đụng giới hạn của hệ điều hành) | Giảm số thread, dùng thread pool hoặc virtual thread, giảm `-Xss` |
| `Direct buffer memory` | Hết direct memory (NIO) | Tăng `-XX:MaxDirectMemorySize`, kiểm tra buffer có được giải phóng |
| `Requested array size exceeds VM limit` | Cố tạo một mảng quá lớn | Sửa logic cấp phát |

:::caution[Đừng bắt OutOfMemoryError để "xử lý"]
Về kỹ thuật bắt được (như trong demo), nhưng chương trình thường đã ở trạng thái dở dang: một thread vừa chết, một cấu trúc dữ liệu cập nhật một nửa. Cách tốt hơn là để JVM **sinh heap dump rồi thoát**, và để hệ thống giám sát (Kubernetes, systemd) khởi động lại.
:::

## Điều tra khi hết bộ nhớ

**Bước 1: bật sẵn heap dump tự động**, trước khi sự cố xảy ra:

```text
-XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/var/dumps/
```

**Bước 2: quan sát heap lúc chạy**, không cần dừng ứng dụng (`<pid>` lấy bằng lệnh `jps` hoặc `jcmd`):

```text
jstat -gcutil <pid> 1000                     # in mức dùng từng vùng heap mỗi giây
jcmd <pid> GC.class_histogram                # số object và dung lượng theo từng class
jcmd <pid> GC.heap_dump /tmp/heap.hprof      # lấy heap dump theo yêu cầu
```

**Bước 3: phân tích heap dump** bằng Eclipse MAT, VisualVM hoặc IntelliJ Profiler:

1. Xem **dominator tree** để biết object nào giữ nhiều bộ nhớ nhất.
2. Chọn một object đáng ngờ, dùng **Path to GC Roots** (loại trừ weak/soft reference). Đường đi ra gốc chính là **thủ phạm giữ tham chiếu**: thường là một `static` map, một thread, hoặc một listener.
3. Lấy hai heap dump cách nhau một khoảng thời gian rồi **so sánh**: class nào tăng nhiều nhất là nghi phạm hàng đầu.

**Bước 4: dùng Java Flight Recorder** (có sẵn trong JDK, overhead thấp, bật được trên production) khi cần xem việc cấp phát object theo thời gian.

## Tự kiểm tra

<details>
<summary>Java có GC rồi sao vẫn rò rỉ bộ nhớ? Cho một ví dụ.</summary>

Vì GC chỉ thu hồi object không truy cập được. Nếu object không còn dùng nhưng vẫn bị tham chiếu từ GC root thì GC phải giữ lại. Ví dụ: đưa object vào một `static Map` dùng làm cache rồi không bao giờ xóa, hoặc đăng ký listener mà không hủy.
</details>

<details>
<summary>Soft và weak reference khác nhau thế nào?</summary>

Object chỉ còn weak reference bị thu hồi ở **lần GC kế tiếp**. Object chỉ còn soft reference được giữ cho tới khi JVM **sắp hết bộ nhớ**. Vì thế soft hợp cho cache, còn weak hợp cho metadata gắn với vòng đời của object khác.
</details>

<details>
<summary>Vì sao ThreadLocal trong thread pool dễ gây rò rỉ?</summary>

Thread trong pool sống rất lâu và được dùng lại. Giá trị `ThreadLocal` nằm trong thread, nên sống cùng thread. Nếu không `remove()` sau mỗi request, giá trị (và mọi thứ nó trỏ tới, có khi cả class loader của web app) bị giữ mãi.
</details>

<details>
<summary>Làm sao biết heap đầy là do rò rỉ hay do heap nhỏ?</summary>

Theo dõi mức heap **sau mỗi lần GC**. Nếu nó tăng đều theo thời gian (đường nền dốc lên) thì là rò rỉ. Nếu nó đi ngang rồi dao động quanh một mức cao thì ứng dụng thật sự cần nhiều bộ nhớ hơn, và tăng `-Xmx` là hợp lý.
</details>

## Thực hành

### 1. Đoán kết quả



```java title="KeyLeakPredict.java"
import java.util.HashMap;
import java.util.Map;
import java.util.WeakHashMap;

public class KeyLeakPredict {
    static class SessionId {
        final int id;
        SessionId(int id) { this.id = id; }
    }
    record SafeId(int id) { }

    public static void main(String[] args) throws InterruptedException {
        Map<SessionId, String> a = new HashMap<>();
        Map<SafeId, String> b = new HashMap<>();
        for (int i = 0; i < 1000; i++) {
            a.put(new SessionId(i % 10), "phiên");
            b.put(new SafeId(i % 10), "phiên");
        }
        System.out.println(a.size());                       // (1)
        System.out.println(b.size());                       // (2)
        System.out.println(a.remove(new SessionId(1)));     // (3)

        Map<String, String> weak = new WeakHashMap<>();
        weak.put("hằng số", "x");
        weak.put(new String("tạo lúc chạy"), "y");
        System.gc();
        Thread.sleep(200);
        System.out.println(weak.size());                    // (4)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
1000
10
null
1
```

- (1) `SessionId` không có `equals`/`hashCode` nên mỗi object là một key mới. Map tăng mãi dù chỉ có 10 phiên.
- (2) Record có sẵn `equals`/`hashCode` theo giá trị.
- (3) Cũng vì lý do đó, không thể xóa được entry nào bằng key mới tạo. Đây là rò rỉ không có cách dọn.
- (4) Chuỗi viết thẳng trong code được string pool giữ nên không bị thu hồi. Chỉ chuỗi tạo bằng `new String` mất. Đừng dùng chuỗi làm key của `WeakHashMap`.
</details>

### 2. Sửa lỗi

Mỗi lần mở màn hình, một listener được đăng ký. Màn hình đã đóng nhưng vẫn nhận sự kiện và vẫn nằm trong bộ nhớ.

```java title="ListenerLeak.java"
import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;

public class ListenerLeak {
    static class EventBus {
        private final List<Consumer<String>> listeners = new ArrayList<>();
        void subscribe(Consumer<String> l) { listeners.add(l); }
        void unsubscribe(Consumer<String> l) { listeners.remove(l); }
        void publish(String event) { listeners.forEach(l -> l.accept(event)); }
        int count() { return listeners.size(); }
    }

    static class Screen implements AutoCloseable {
        private final EventBus bus;
        Screen(EventBus bus) {
            this.bus = bus;
            bus.subscribe(this::onEvent);
        }
        @Override public void close() { bus.unsubscribe(this::onEvent); }
        void onEvent(String e) { }
    }

    public static void main(String[] args) {
        EventBus bus = new EventBus();
        for (int i = 0; i < 100; i++) {
            try (Screen s = new Screen(bus)) {
                bus.publish("mở");
            }
        }
        System.out.println("Listener còn lại: " + bus.count() + " (mong đợi 0)");
    }
}
```

<details>
<summary>Lời giải</summary>

Code có gọi `unsubscribe`, nhưng hai lần viết `this::onEvent` tạo ra **hai object khác nhau**, và lambda không có `equals` theo nội dung. `remove` không tìm thấy gì để xóa và cũng không báo lỗi. Lưu method reference vào một field, rồi dùng chính object đó cho cả đăng ký lẫn hủy.

```java
private final Consumer<String> listener = this::onEvent;    // giữ đúng một object

Screen(EventBus bus) {
    this.bus = bus;
    bus.subscribe(listener);
}
@Override public void close() { bus.unsubscribe(listener); }
```
</details>

### 3. Tự viết

Viết cache có giới hạn: tối đa `maxSize` phần tử (bỏ phần tử vào sớm nhất), và mỗi phần tử hết hạn sau `ttl` mili giây. Đồng hồ được truyền từ ngoài vào để kiểm tra được mà không cần chờ.

```java title="BoundedCache.java"
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.function.LongSupplier;

public class BoundedCache<K, V> {
    private record Entry<V>(V value, long expiresAt) { }

    private final Map<K, Entry<V>> map = new LinkedHashMap<>();
    private final int maxSize;
    private final long ttl;
    private final LongSupplier clock;

    BoundedCache(int maxSize, long ttl, LongSupplier clock) {
        this.maxSize = maxSize;
        this.ttl = ttl;
        this.clock = clock;
    }

    void put(K key, V value) {
        map.put(key, new Entry<>(value, 0));    // TODO: thời điểm hết hạn, giới hạn kích thước
    }

    V get(K key) {
        Entry<V> e = map.get(key);
        return e == null ? null : e.value();    // TODO: hết hạn thì xóa và trả về null
    }

    int size() { return map.size(); }

    public static void main(String[] args) {
        long[] now = {0};
        BoundedCache<String, Integer> c = new BoundedCache<>(2, 100, () -> now[0]);
        c.put("a", 1);
        c.put("b", 2);
        check("đọc được", 1, c.get("a"));
        c.put("c", 3);
        check("không vượt giới hạn", 2, c.size());
        check("phần tử vào sớm nhất bị bỏ", null, c.get("a"));
        now[0] = 99;
        check("chưa hết hạn", 2, c.get("b"));
        now[0] = 100;
        check("đã hết hạn", null, c.get("b"));
        check("phần tử hết hạn bị xóa khỏi map", 1, c.size());
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- Lưu thời điểm hết hạn khi `put`, so với đồng hồ khi `get`.
- `LinkedHashMap` giữ thứ tự thêm vào, nên phần tử đầu tiên của iterator là phần tử cũ nhất.
</details>

<details>
<summary>Lời giải</summary>

Cache này vẫn còn điểm yếu: phần tử hết hạn mà không ai đọc thì nằm lại cho tới khi bị đẩy ra. Giới hạn kích thước đảm bảo bộ nhớ không tăng mãi. Dự án thật nên dùng thư viện như Caffeine.

```java
void put(K key, V value) {
    map.remove(key);                        // ghi lại thì được xếp vào cuối
    map.put(key, new Entry<>(value, clock.getAsLong() + ttl));
    if (map.size() > maxSize) {
        Iterator<K> it = map.keySet().iterator();
        it.next();
        it.remove();                        // phần tử vào sớm nhất
    }
}

V get(K key) {
    Entry<V> e = map.get(key);
    if (e == null) return null;
    if (clock.getAsLong() >= e.expiresAt()) {
        map.remove(key);
        return null;
    }
    return e.value();
}
```
</details>

## Tóm tắt 30 giây

> Memory leak trong Java là object đã hết dùng nhưng vẫn truy cập được từ GC root, thường do collection static không giới hạn, listener không hủy, ThreadLocal trong thread pool hoặc rò rỉ class loader. Có bốn mức reference: strong không bao giờ bị thu hồi, soft bị thu hồi khi thiếu bộ nhớ, weak bị thu hồi ở lần GC kế tiếp (nền của WeakHashMap), phantom dùng để dọn tài nguyên sau khi object chết. OutOfMemoryError là một họ lỗi, nên đọc thông báo để biết vùng nào hết. Điều tra bằng heap dump (bật `HeapDumpOnOutOfMemoryError`), tìm đường tới GC root của object đang chiếm nhiều bộ nhớ nhất.

## Nguồn tham khảo

- [Java API: package java.lang.ref](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/ref/package-summary.html)
- [Java Troubleshooting Guide: Troubleshoot Memory Leaks](https://docs.oracle.com/en/java/javase/21/troubleshoot/troubleshooting-memory-leaks.html)
