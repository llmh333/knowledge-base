---
title: "ConcurrentHashMap và concurrent collections"
sidebar_label: Concurrent collections
description: Vì sao Hashtable và synchronizedMap chậm, ConcurrentHashMap hoạt động thế nào trong Java 7 và Java 8, thao tác nguyên tử compute và merge, weakly consistent iterator, CopyOnWriteArrayList, ConcurrentSkipListMap.
tags: [concurrency, collections, interview]
---

## Câu hỏi phỏng vấn thường gặp

- `HashMap`, `Hashtable`, `Collections.synchronizedMap` và `ConcurrentHashMap` khác nhau thế nào?
- `ConcurrentHashMap` hoạt động bên trong thế nào? Java 7 và Java 8 khác nhau ra sao?
- Tại sao `ConcurrentHashMap` không cho phép key hoặc value `null`?
- `CopyOnWriteArrayList` dùng khi nào?

## Vì sao không dùng HashMap, Hashtable hay synchronizedMap?

- **`HashMap`** không thread-safe: nhiều thread cùng `put` có thể làm mất dữ liệu, và ở Java 7 trở về trước còn có thể tạo vòng lặp vô hạn trong danh sách bucket khi resize (CPU lên 100%).
- **`Hashtable`** và **`Collections.synchronizedMap(map)`** thread-safe bằng cách khóa **toàn bộ map** cho mọi thao tác, kể cả đọc. Tại một thời điểm chỉ một thread làm việc được với map, nên rất chậm khi có nhiều thread.
- Ngoài ra, chúng vẫn gặp bẫy **check-then-act**: `if (!map.containsKey(k)) map.put(k, v)` là hai lời gọi riêng, không nguyên tử.

## ConcurrentHashMap hoạt động thế nào?

**Java 7**: map được chia thành nhiều **segment** (mặc định 16), mỗi segment có lock riêng. Tối đa 16 thread ghi cùng lúc trên các segment khác nhau.

**Java 8 trở đi** (cách hiện tại): bỏ segment, cấu trúc giống `HashMap` (mảng bucket, danh sách liên kết, cây đỏ đen khi bucket đông):
- **Đọc (`get`) không khóa**: các node dùng biến `volatile` nên luôn thấy dữ liệu mới nhất.
- **Ghi vào bucket rỗng**: dùng **CAS**, không khóa.
- **Ghi vào bucket đã có dữ liệu**: chỉ `synchronized` trên **node đầu tiên của bucket đó**. Các thread ghi vào bucket khác nhau không chặn nhau.
- **Resize**: nhiều thread có thể **cùng giúp** chuyển dữ liệu sang mảng mới.

Kết quả: mức độ song song gần bằng số bucket, thay vì 16 như Java 7.

## Dùng đúng: thao tác nguyên tử

Từng method của `ConcurrentHashMap` thread-safe, nhưng **chuỗi** các lời gọi thì không. Dùng các method nguyên tử có sẵn:

| Thay vì | Dùng |
|---|---|
| `if (!map.containsKey(k)) map.put(k, v)` | `map.putIfAbsent(k, v)` |
| `if (map.get(k) == null) map.put(k, create())` | `map.computeIfAbsent(k, key -> create())` |
| `map.put(k, map.get(k) + 1)` | `map.merge(k, 1, Integer::sum)` |
| `if (map.get(k).equals(old)) map.put(k, newV)` | `map.replace(k, old, newV)` |
| `if (map.get(k).equals(v)) map.remove(k)` | `map.remove(k, v)` |

```java title="ConcurrentMapDemo.java"
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.LongAdder;

public class ConcurrentMapDemo {
    public static void main(String[] args) throws InterruptedException {
        Map<String, Integer> unsafe = new HashMap<>();
        Map<String, Integer> wrongUse = new ConcurrentHashMap<>();
        Map<String, Integer> rightUse = new ConcurrentHashMap<>();
        ConcurrentHashMap<String, LongAdder> adders = new ConcurrentHashMap<>();

        ExecutorService pool = Executors.newFixedThreadPool(8);
        for (int t = 0; t < 8; t++) {
            pool.submit(() -> {
                for (int i = 0; i < 10_000; i++) {
                    String key = "k" + (i % 10);
                    unsafe.merge(key, 1, Integer::sum);                     // HashMap: không thread-safe
                    wrongUse.put(key, wrongUse.getOrDefault(key, 0) + 1);   // hai lời gọi: race condition
                    rightUse.merge(key, 1, Integer::sum);                   // một thao tác nguyên tử
                    adders.computeIfAbsent(key, k -> new LongAdder()).increment(); // nhanh nhất khi tranh chấp cao
                }
            });
        }
        pool.shutdown();
        pool.awaitTermination(10, TimeUnit.SECONDS);

        System.out.println("Mong đợi tổng:       80000");
        System.out.println("HashMap:             " + sum(unsafe) + " (thường sai)");
        System.out.println("CHM dùng sai:        " + sum(wrongUse) + " (thường sai)");
        System.out.println("CHM dùng merge:      " + sum(rightUse));
        System.out.println("CHM + LongAdder:     " + adders.values().stream().mapToLong(LongAdder::sum).sum());

        // Iterator weakly consistent: sửa map trong lúc duyệt KHÔNG ném ConcurrentModificationException
        Map<Integer, String> chm = new ConcurrentHashMap<>(Map.of(1, "a", 2, "b", 3, "c"));
        for (Integer k : chm.keySet()) {
            if (k == 1) chm.remove(2);
        }
        System.out.println("sau khi xóa lúc duyệt: " + chm);

        // CopyOnWriteArrayList: mỗi lần ghi copy cả mảng; iterator duyệt trên bản chụp cũ
        List<String> listeners = new CopyOnWriteArrayList<>(List.of("log", "email"));
        for (String l : listeners) {
            listeners.add("sms");          // không lỗi, vòng lặp chỉ thấy 2 phần tử ban đầu
        }
        System.out.println("listeners: " + listeners);

        try {
            new ConcurrentHashMap<String, String>().put("key", null);
        } catch (NullPointerException e) {
            System.out.println("ConcurrentHashMap không cho phép null");
        }
    }

    static int sum(Map<String, Integer> map) {
        return map.values().stream().mapToInt(Integer::intValue).sum();
    }
}
```

:::caution[Bẫy: computeIfAbsent]
- Hàm truyền vào `compute`/`computeIfAbsent`/`merge` chạy **trong lúc giữ lock của bucket**. Hàm đó phải **nhanh**, không gọi database hay API, và **không được sửa chính map đó** (có thể gây deadlock hoặc `IllegalStateException`).
- `size()` chỉ là con số ước lượng khi có thread khác đang ghi. Đừng dựa vào nó để ra quyết định (như "nếu size < 100 thì put").
:::

## Tại sao không cho phép null?

Trong `HashMap`, `get(k)` trả về `null` có thể là "không có key" hoặc "key có value là null", và bạn có thể phân biệt bằng `containsKey(k)`. Trong môi trường đa luồng, giữa lúc gọi `get` và lúc gọi `containsKey`, thread khác có thể đã thay đổi map, nên **không thể phân biệt** được hai trường hợp. Cấm `null` để `null` luôn có một nghĩa duy nhất: "không có".

## Iterator weakly consistent

Iterator của các concurrent collection **không ném `ConcurrentModificationException`**. Nó duyệt trên trạng thái của collection tại một thời điểm nào đó, và **có thể hoặc không** thấy các thay đổi xảy ra trong lúc duyệt. Đổi lại, kết quả duyệt không phải là một bản chụp chính xác.

## Các concurrent collection khác

| Class | Thay cho | Đặc điểm |
|---|---|---|
| `ConcurrentHashMap` | `HashMap` | Như trên |
| `ConcurrentSkipListMap` / `ConcurrentSkipListSet` | `TreeMap` / `TreeSet` | Có thứ tự, dùng skip list, các thao tác O(log n) không khóa. Hỗ trợ `headMap`, `tailMap`, `subMap` như `NavigableMap` |
| `CopyOnWriteArrayList` / `CopyOnWriteArraySet` | `ArrayList` / `Set` | **Mỗi lần ghi copy toàn bộ mảng**. Đọc và duyệt rất nhanh, không khóa. Chỉ hợp khi **đọc rất nhiều, ghi rất ít** (danh sách listener, cấu hình) |
| `ConcurrentLinkedQueue` / `ConcurrentLinkedDeque` | `Queue` / `Deque` | Không chặn, dùng CAS. Không có `put`/`take` chờ như `BlockingQueue` |
| Các `BlockingQueue` | | Xem bài BlockingQueue |

## Tự kiểm tra

<details>
<summary>Dùng ConcurrentHashMap làm cache: cache.computeIfAbsent(key, k -&gt; callRemoteApi(k)). Có vấn đề gì?</summary>

Hàm gọi API chạy trong khi giữ lock của bucket. Nếu API chậm, mọi thread cần key **cùng bucket** (không chỉ cùng key) đều phải chờ. Nên dùng thư viện cache chuyên dụng (Caffeine), hoặc lưu `CompletableFuture` làm value để việc gọi API diễn ra bên ngoài lock.
</details>

<details>
<summary>Vì sao CopyOnWriteArrayList không hợp làm danh sách đơn hàng được thêm liên tục?</summary>

Mỗi lần `add` phải copy toàn bộ mảng, O(n) thời gian và tạo ra một mảng mới. Danh sách lớn và ghi thường xuyên sẽ rất chậm và tạo nhiều rác cho GC.
</details>

## Tóm tắt 30 giây

> `Hashtable` và `synchronizedMap` khóa toàn bộ map nên chậm. `ConcurrentHashMap` ở Java 8+ đọc không khóa, ghi vào bucket rỗng bằng CAS, và chỉ khóa node đầu của bucket khi ghi vào bucket đã có dữ liệu. Phải dùng các thao tác nguyên tử như `putIfAbsent`, `computeIfAbsent`, `merge` thay cho check-then-act. Không cho phép `null` vì sẽ không phân biệt được "không có key" với "value là null". Iterator là weakly consistent. `CopyOnWriteArrayList` chỉ hợp khi đọc nhiều ghi rất ít.

## Nguồn tham khảo

- [Jenkov: Java ConcurrentMap](https://jenkov.com/tutorials/java-util-concurrent/concurrentmap.html)
- [Jenkov: ConcurrentNavigableMap](https://jenkov.com/tutorials/java-util-concurrent/concurrentnavigablemap.html)
