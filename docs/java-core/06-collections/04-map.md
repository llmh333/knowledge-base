---
title: Map và HashMap hoạt động bên trong
sidebar_label: Map và HashMap
description: Cấu trúc bên trong HashMap, hàm hash, collision, treeify, load factor và resize, HashMap không thread-safe, LinkedHashMap làm LRU cache, TreeMap, các method compute và merge.
tags: [collections, hashmap]
---

## Câu hỏi tự hỏi

- `HashMap` hoạt động bên trong như thế nào? Chuyện gì xảy ra khi gọi `put`?
- Collision là gì? Java 8 cải tiến gì cho `HashMap`?
- Load factor là gì? Tại sao capacity luôn là lũy thừa của 2?
- `HashMap`, `LinkedHashMap`, `TreeMap`, `Hashtable`, `ConcurrentHashMap` khác nhau thế nào?

Đây là phần kiến thức **quan trọng nhất** của Collections, nên hiểu thật kỹ.

## Cấu trúc bên trong

`HashMap` là một **mảng các bucket** (`Node<K,V>[] table`). Mỗi bucket là đầu của một **danh sách liên kết** các `Node`, hoặc một **cây đỏ đen** khi bucket quá đông.

```mermaid
flowchart LR
  subgraph table["table (capacity = 16)"]
    b0["[0]"]
    b1["[1]"]
    b2["[2]"]
    b3["..."]
    b15["[15]"]
  end
  b1 --> n1["Node<br/>hash, key='an', value, next"] --> n2["Node<br/>key='bình'"]
  b2 --> n3["Node<br/>key='châu'"]
  b15 --> t["TreeNode (cây đỏ đen)<br/>khi bucket có từ 8 node"]
```

Mỗi `Node` chứa 4 thứ: `hash` (lưu lại để khỏi tính lại), `key`, `value`, `next`.

## `put(key, value)` diễn ra thế nào?

1. **Tính hash**: `h = key.hashCode()`, rồi trộn bit: `hash = h ^ (h >>> 16)`. Bước trộn này đưa ảnh hưởng của 16 bit cao xuống 16 bit thấp, vì bước sau chỉ dùng các bit thấp.
2. **Tìm bucket**: `index = (n - 1) & hash`, với `n` là capacity. Vì `n` luôn là **lũy thừa của 2**, phép `&` này cho kết quả giống `hash % n` nhưng nhanh hơn nhiều.
3. **Bucket trống**: tạo `Node` mới đặt vào đó.
4. **Bucket đã có node**: duyệt từng node, so sánh `hash` trước (rẻ), rồi `==` hoặc `equals()` trên key:
   - Tìm thấy key trùng: **ghi đè value**, trả về value cũ.
   - Không thấy: thêm node mới vào cuối danh sách. Đây là **collision** (va chạm).
5. **Treeify**: nếu danh sách trong bucket dài tới **8** node **và** capacity đã từ **64** trở lên, danh sách được chuyển thành **cây đỏ đen**. Nếu capacity còn nhỏ hơn 64, `HashMap` chọn resize thay vì treeify. Khi số node giảm xuống **6**, cây được chuyển lại thành danh sách.
6. **Resize**: nếu `size > capacity × loadFactor`, nhân đôi capacity và chia lại các node.

`get(key)` đi lại đúng các bước 1, 2, 4.

### Load factor và resize

- Capacity mặc định là **16**, load factor mặc định là **0,75**. Map sẽ resize khi có hơn 12 phần tử.
- Resize **nhân đôi** capacity. Vì capacity là lũy thừa của 2, mỗi node chỉ có hai khả năng: **giữ nguyên vị trí** hoặc **chuyển sang `vị trí cũ + capacity cũ`**, tùy vào một bit duy nhất của hash. Việc chia lại vì thế rất rẻ.
- Load factor 0,75 là điểm cân bằng: cao hơn thì tiết kiệm bộ nhớ nhưng nhiều collision, thấp hơn thì ít collision nhưng tốn bộ nhớ.

:::tip[Áp dụng thực tế]
Biết trước số phần tử thì khởi tạo sẵn để tránh resize nhiều lần. Từ Java 19 có `HashMap.newHashMap(1000)`, method này tự tính capacity phù hợp với load factor. Với bản cũ hơn: `new HashMap<>((int) (1000 / 0.75f) + 1)`.
:::

### Vì sao Java 8 thêm treeify?

Nếu nhiều key có **cùng bucket** (do `hashCode` kém, hoặc kẻ tấn công cố tình gửi lên các key va chạm nhau), một bucket biến thành danh sách dài và `get` thoái hóa thành **O(n)**. Dùng cây đỏ đen đưa trường hợp xấu nhất về **O(log n)**. Đây là cách chống tấn công kiểu "hash flooding" vào các web server dùng `HashMap` để lưu tham số request.

## Ví dụ: các method hiện đại của Map

```java title="MapDemo.java"
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

public class MapDemo {
    // LinkedHashMap ở chế độ accessOrder = true + removeEldestEntry → LRU cache trong vài dòng
    static class LruCache<K, V> extends LinkedHashMap<K, V> {
        private final int capacity;
        LruCache(int capacity) {
            super(16, 0.75f, true);   // true: thứ tự theo lần TRUY CẬP gần nhất
            this.capacity = capacity;
        }
        @Override
        protected boolean removeEldestEntry(Map.Entry<K, V> eldest) {
            return size() > capacity; // vượt sức chứa thì bỏ phần tử lâu nhất không dùng
        }
    }

    public static void main(String[] args) {
        // Đếm số lần xuất hiện: merge
        Map<String, Integer> count = new HashMap<>();
        for (String w : "a b a c b a".split(" ")) {
            count.merge(w, 1, Integer::sum);   // chưa có thì đặt 1, có rồi thì cộng thêm 1
        }
        System.out.println(count);             // {a=3, b=2, c=1}

        // Gom nhóm: computeIfAbsent
        Map<Integer, List<String>> byLength = new TreeMap<>(); // TreeMap: key được sắp xếp
        for (String name : List.of("An", "Bình", "Hoa", "Châu", "Tú")) {
            byLength.computeIfAbsent(name.length(), k -> new ArrayList<>()).add(name);
        }
        System.out.println(byLength);          // {2=[An, Tú], 3=[Hoa], 4=[Bình, Châu]}

        System.out.println(count.getOrDefault("z", 0)); // 0, thay vì null

        // Duyệt map: dùng entrySet để lấy cả key lẫn value trong một lần
        for (Map.Entry<String, Integer> e : count.entrySet()) {
            System.out.print(e.getKey() + "→" + e.getValue() + " ");
        }
        System.out.println();

        LruCache<String, String> cache = new LruCache<>(2);
        cache.put("u1", "An");
        cache.put("u2", "Bình");
        cache.get("u1");                       // u1 vừa được dùng
        cache.put("u3", "Châu");               // vượt sức chứa: loại u2 (lâu nhất không dùng)
        System.out.println(cache.keySet());    // [u1, u3]

        // HashMap cho phép một key null
        Map<String, String> m = new HashMap<>();
        m.put(null, "giá trị của key null");
        System.out.println(m.get(null));
    }
}
```

## So sánh các loại Map

| | `HashMap` | `LinkedHashMap` | `TreeMap` | `Hashtable` | `ConcurrentHashMap` |
|---|---|---|---|---|---|
| Thứ tự | Không | Thêm vào / truy cập | Sắp xếp theo key | Không | Không |
| `get` / `put` | O(1) | O(1) | O(log n) | O(1) | O(1) |
| Key `null` | 1 key | 1 key | ❌ | ❌ | ❌ |
| Thread-safe | ❌ | ❌ | ❌ | ✅ (khóa cả map, chậm) | ✅ (khóa từng bucket) |
| Dùng khi | Mặc định | Giữ thứ tự, LRU cache | Cần sắp xếp, tìm theo khoảng | **Không dùng** (di sản) | Dùng chung giữa nhiều thread |

## Bẫy thường gặp

:::caution[Bẫy thường gặp]
- **`HashMap` không thread-safe.** Nhiều thread cùng `put` có thể làm mất dữ liệu, và ở Java 7 trở về trước còn có thể tạo vòng lặp vô hạn trong danh sách khi resize. Dùng `ConcurrentHashMap`. `Collections.synchronizedMap` cũng thread-safe nhưng khóa toàn bộ map nên chậm hơn.
- **Key phải override đúng cả `equals` và `hashCode`**, và **không được thay đổi** sau khi đã đưa vào map. Dùng `String`, wrapper, `enum` hoặc `record` làm key là an toàn nhất.
- **`get` trả về `null` có hai nghĩa**: không có key, hoặc có key nhưng value là `null`. Dùng `containsKey` hoặc `getOrDefault` để phân biệt.
- **Duyệt `keySet()` rồi gọi `get(key)` cho từng key** là tra cứu thừa. Dùng `entrySet()` hoặc `forEach((k, v) -> ...)`.
:::

## Tự kiểm tra

<details>
<summary>Nếu mọi key đều có hashCode() trả về cùng một số thì chuyện gì xảy ra?</summary>

Mọi key rơi vào cùng một bucket. Map vẫn chạy đúng, vì `equals` vẫn phân biệt được các key, nhưng rất chậm: O(n) với danh sách liên kết, hoặc O(log n) sau khi bucket được treeify (cần key cài đặt `Comparable` để cây hoạt động hiệu quả).
</details>

<details>
<summary>Tại sao capacity của HashMap luôn là lũy thừa của 2?</summary>

Để tính vị trí bucket bằng phép `(n - 1) & hash` thay cho phép chia lấy dư (chậm hơn), và để khi resize, mỗi node chỉ cần xét đúng một bit để biết giữ nguyên chỗ hay chuyển sang `vị trí + n cũ`. Bạn truyền capacity 17 thì `HashMap` cũng tự làm tròn lên 32.
</details>

<details>
<summary>Tại sao ConcurrentHashMap không cho key hoặc value null, trong khi HashMap cho?</summary>

Trong môi trường đa luồng, `get(key)` trả về `null` sẽ không phân biệt được "không có key" với "value là null". Bạn cũng không thể gọi `containsKey` rồi `get` để kiểm tra, vì giữa hai lời gọi đó thread khác có thể đã sửa map. Cấm `null` loại bỏ hoàn toàn sự mơ hồ này.
</details>

## Thực hành

### 1. Đoán kết quả

Ghi ra giấy kết quả của 5 dòng in, rồi mới chạy.

```java title="MapPredict.java"
import java.util.HashMap;
import java.util.Map;

public class MapPredict {
    public static void main(String[] args) {
        Map<String, Integer> m = new HashMap<>();
        System.out.println("Aa".hashCode() == "BB".hashCode()); // (1)
        m.put("Aa", 1);
        m.put("BB", 2);
        System.out.println(m.size());                           // (2)
        System.out.println(m.put("Aa", 3));                     // (3)
        System.out.println(m.merge("BB", 5, (a, b) -> null));   // (4)
        System.out.println(m);                                  // (5)
    }
}
```

<details>
<summary>Kết quả và giải thích</summary>

```text
true
2
1
null
{Aa=3}
```

- (1) Hai chuỗi khác nhau vẫn có thể cùng `hashCode`, ở đây đều là 2112.
- (2) Cùng bucket nhưng `equals` khác nhau, nên là hai key riêng.
- (3) `put` trả về giá trị **cũ** khi ghi đè.
- (4) Hàm trong `merge` trả về `null` thì key bị **xóa**.
- (5) `BB` đã bị xóa ở dòng trên.
</details>

### 2. Sửa lỗi

Cache này phải gọi database 2 lần, nhưng thực tế gọi 4 lần. Vì sao? Sửa method `find`.

```java title="UserCache.java"
import java.util.HashMap;
import java.util.Map;

public class UserCache {
    static final Map<String, String> cache = new HashMap<>();
    static int dbCalls = 0;

    static String loadFromDb(String id) {
        dbCalls++;
        return id.equals("u1") ? "An" : null;   // không có user thì trả về null
    }

    static String find(String id) {
        String name = cache.get(id);
        if (name == null) {
            name = loadFromDb(id);
            cache.put(id, name);
        }
        return name;
    }

    public static void main(String[] args) {
        for (int i = 0; i < 3; i++) find("u1");
        for (int i = 0; i < 3; i++) find("khong-co");
        System.out.println("Số lần gọi DB: " + dbCalls + " (mong đợi 2)");
    }
}
```

<details>
<summary>Lời giải</summary>

`get` trả về `null` cho cả "chưa có trong cache" lẫn "đã lưu và giá trị là null". User không tồn tại vì thế bị hỏi lại database mỗi lần. Dùng `containsKey` để phân biệt.

`computeIfAbsent` không giúp được ở đây: khi hàm trả về `null`, nó không lưu gì vào map.

```java
static String find(String id) {
    if (!cache.containsKey(id)) {
        cache.put(id, loadFromDb(id));
    }
    return cache.get(id);
}
```
</details>

### 3. Tự viết

Viết `put` và `get` cho một `HashMap` thu nhỏ. Yêu cầu: xử lý va chạm bằng danh sách liên kết, cho phép key `null`, gấp đôi bảng khi vượt 75%.

```java title="MiniHashMap.java"
import java.util.Objects;

public class MiniHashMap<K, V> {
    private static class Node<K, V> {
        final K key;
        V value;
        Node<K, V> next;
        Node(K key, V value, Node<K, V> next) { this.key = key; this.value = value; this.next = next; }
    }

    @SuppressWarnings("unchecked")
    private Node<K, V>[] table = (Node<K, V>[]) new Node[4];
    private int size;

    public V put(K key, V value) {
        return null;    // TODO
    }

    public V get(K key) {
        return null;    // TODO
    }

    public int size() { return size; }
    int capacity() { return table.length; }

    public static void main(String[] args) {
        MiniHashMap<String, Integer> m = new MiniHashMap<>();
        check("put key mới trả về null", null, m.put("Aa", 1));
        m.put("BB", 2);                                  // cùng hashCode với "Aa"
        check("va chạm vẫn đọc đúng Aa", 1, m.get("Aa"));
        check("va chạm vẫn đọc đúng BB", 2, m.get("BB"));
        check("ghi đè trả về giá trị cũ", 1, m.put("Aa", 10));
        check("ghi đè không tăng size", 2, m.size());
        m.put(null, 99);
        check("key null", 99, m.get(null));
        check("key không tồn tại", null, m.get("zz"));
        for (int i = 0; i < 100; i++) m.put("k" + i, i);
        check("size sau khi thêm nhiều", 103, m.size());
        check("đọc đúng sau resize", 57, m.get("k57"));
        check("capacity đã tăng", 256, m.capacity());
    }

    static void check(String name, Object expected, Object actual) {
        boolean ok = java.util.Objects.equals(expected, actual);
        System.out.println(ok ? "PASS " + name : "FAIL " + name + ": mong đợi " + expected + ", nhận " + actual);
    }
}
```

<details>
<summary>Gợi ý</summary>

- Viết trước một hàm tính vị trí bucket, dùng chung cho `put`, `get` và lúc mở rộng bảng.
- `Objects.equals` so sánh được cả key `null`.
- Khi mở rộng, phải tính lại vị trí của **mọi** node theo kích thước mới.
</details>

<details>
<summary>Lời giải</summary>

Quên tính lại vị trí khi mở rộng là lỗi hay gặp nhất: `size` vẫn đúng nhưng `get` không tìm thấy nhiều key.

```java
private int indexFor(Object key, int capacity) {
    int h = key == null ? 0 : key.hashCode();
    return (capacity - 1) & (h ^ (h >>> 16));
}

public V put(K key, V value) {
    int i = indexFor(key, table.length);
    for (Node<K, V> n = table[i]; n != null; n = n.next) {
        if (Objects.equals(n.key, key)) {
            V old = n.value;
            n.value = value;
            return old;
        }
    }
    table[i] = new Node<>(key, value, table[i]);
    if (++size > table.length * 0.75) resize();
    return null;
}

public V get(K key) {
    for (Node<K, V> n = table[indexFor(key, table.length)]; n != null; n = n.next) {
        if (Objects.equals(n.key, key)) return n.value;
    }
    return null;
}

@SuppressWarnings("unchecked")
private void resize() {
    Node<K, V>[] bigger = (Node<K, V>[]) new Node[table.length * 2];
    for (Node<K, V> head : table) {
        for (Node<K, V> n = head; n != null; n = n.next) {
            int i = indexFor(n.key, bigger.length);
            bigger[i] = new Node<>(n.key, n.value, bigger[i]);
        }
    }
    table = bigger;
}
```
</details>

## Tóm tắt 30 giây

> `HashMap` là mảng các bucket. Khi `put`, nó tính `hashCode`, trộn bit, lấy `(n - 1) & hash` để chọn bucket, rồi dùng `equals` để tìm key trùng trong bucket. Key khác nhau mà cùng bucket là collision, được nối thành danh sách liên kết, và từ Java 8 được chuyển thành cây đỏ đen khi bucket có từ 8 node (capacity từ 64). Khi số phần tử vượt capacity × 0,75, map nhân đôi capacity. `HashMap` không thread-safe, nên dùng `ConcurrentHashMap` khi có nhiều thread. Key phải immutable và override đúng `equals`/`hashCode`.

## Nguồn tham khảo

- [Jenkov: Java Map](https://jenkov.com/tutorials/java-collections/map.html)
- [Jenkov: Java SortedMap](https://jenkov.com/tutorials/java-collections/sortedmap.html)
- [Jenkov: Java NavigableMap](https://jenkov.com/tutorials/java-collections/navigablemap.html)
- [Jenkov: Java Properties](https://jenkov.com/tutorials/java-collections/properties.html)
