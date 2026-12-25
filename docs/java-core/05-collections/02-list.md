---
title: "List: ArrayList vs LinkedList"
sidebar_label: List
description: ArrayList hoạt động bên trong (mảng động, grow 1.5 lần), LinkedList, vì sao ArrayList gần như luôn thắng, bẫy remove với List<Integer>, subList.
tags: [collections, interview]
---

## Câu hỏi phỏng vấn thường gặp

- `ArrayList` hoạt động bên trong như thế nào? Khi đầy thì làm sao?
- `ArrayList` và `LinkedList` khác nhau thế nào? Khi nào dùng `LinkedList`?
- `list.remove(1)` với `List<Integer>` xóa phần tử nào?
- `ArrayList` có thread-safe không? `Vector` thì sao?

## ArrayList: mảng có thể tự lớn lên

Bên trong `ArrayList` là một **mảng `Object[]`** (`elementData`) và một biến `size` đếm số phần tử thực sự đang dùng.

```mermaid
flowchart LR
  subgraph elementData["elementData (capacity = 10)"]
    a0["A"] --- a1["B"] --- a2["C"] --- a3[" "] --- a4[" "] --- a5["..."]
  end
  size["size = 3"]
```

- **`get(i)`**: O(1), đọc thẳng `elementData[i]`.
- **`add(e)` vào cuối**: nếu còn chỗ thì O(1). Nếu đầy thì **grow**: tạo mảng mới lớn gấp **khoảng 1,5 lần** rồi copy toàn bộ sang. Vì grow ngày càng hiếm, chi phí trung bình (khấu hao) vẫn là O(1).
- **`add(i, e)` / `remove(i)` ở giữa**: phải dịch toàn bộ phần tử phía sau, nên O(n).
- `new ArrayList<>()` ban đầu dùng một mảng rỗng dùng chung. Mảng 10 phần tử chỉ được tạo khi bạn `add` lần đầu.

:::tip[Áp dụng thực tế]
Nếu biết trước số phần tử, khởi tạo luôn capacity: `new ArrayList<>(10_000)`, để tránh grow và copy nhiều lần.
:::

## LinkedList: danh sách liên kết đôi

Mỗi phần tử nằm trong một object `Node` riêng, chứa giá trị và hai con trỏ `prev`, `next`.

```mermaid
flowchart LR
  first((first)) --> N1["Node A"]
  N1 <--> N2["Node B"]
  N2 <--> N3["Node C"]
  N3 --- last((last))
```

- Thêm/xóa ở **đầu hoặc cuối**: O(1).
- **`get(i)`**: O(n), phải đi lần lượt từ đầu hoặc cuối (chọn phía gần hơn).
- Thêm/xóa ở giữa: bản thân thao tác nối lại con trỏ là O(1), nhưng **tìm tới vị trí đó mất O(n)**.
- `LinkedList` cài đặt cả `List` lẫn `Deque`.

## Vì sao ArrayList gần như luôn thắng?

Lý thuyết nói `LinkedList` thêm/xóa ở giữa nhanh hơn, nhưng thực tế hiếm khi đúng:

1. **Bộ nhớ**: mỗi `Node` tốn thêm header object và 2 con trỏ. Một `LinkedList` thường tốn bộ nhớ gấp vài lần `ArrayList` cùng số phần tử.
2. **Cache CPU**: phần tử của `ArrayList` nằm liền nhau, CPU đọc một lần được cả loạt. `Node` của `LinkedList` nằm rải rác trên heap, mỗi lần nhảy tới node mới là một lần cache miss.
3. **Copy mảng rất nhanh**: dịch phần tử dùng `System.arraycopy`, được tối ưu ở mức native.

Kết luận: **mặc định dùng `ArrayList`**. Cần thêm/lấy ở hai đầu (queue, stack) thì dùng `ArrayDeque`. `LinkedList` gần như không còn lý do để dùng.

## Những bẫy thường gặp

```java title="ListPitfallsDemo.java"
import java.util.ArrayList;
import java.util.LinkedList;
import java.util.List;

public class ListPitfallsDemo {
    public static void main(String[] args) {
        // 1. remove(int index) vs remove(Object o) với List<Integer>
        List<Integer> nums = new ArrayList<>(List.of(10, 20, 30));
        nums.remove(1);                     // xóa phần tử ở CHỈ SỐ 1 (số 20)
        System.out.println(nums);           // [10, 30]
        nums.remove(Integer.valueOf(10));   // xóa phần tử có GIÁ TRỊ 10
        System.out.println(nums);           // [30]

        // 2. subList là VIEW: sửa subList là sửa list gốc
        List<String> letters = new ArrayList<>(List.of("a", "b", "c", "d", "e"));
        letters.subList(1, 3).clear();      // cách xóa một đoạn rất gọn
        System.out.println(letters);        // [a, d, e]

        // 3. Duyệt LinkedList bằng get(i): O(n^2)
        int n = 30_000;
        List<Integer> linked = new LinkedList<>();
        List<Integer> array = new ArrayList<>();
        for (int i = 0; i < n; i++) { linked.add(i); array.add(i); }

        long start = System.nanoTime();
        long sum = 0;
        for (int i = 0; i < n; i++) sum += linked.get(i);   // mỗi get đi bộ từ đầu hoặc cuối
        long linkedMs = (System.nanoTime() - start) / 1_000_000;

        start = System.nanoTime();
        long sum2 = 0;
        for (int i = 0; i < n; i++) sum2 += array.get(i);
        long arrayMs = (System.nanoTime() - start) / 1_000_000;

        System.out.println(sum == sum2);
        System.out.printf("LinkedList.get: %d ms, ArrayList.get: %d ms%n", linkedMs, arrayMs);
    }
}
```

:::caution[Bẫy phỏng vấn]
- **`remove(1)` trên `List<Integer>`** gọi `remove(int index)`, không phải xóa giá trị 1. Muốn xóa theo giá trị thì truyền `Integer.valueOf(1)`.
- **`subList` là view**: sửa list gốc theo cấu trúc (thêm/xóa) sau khi tạo subList sẽ làm subList ném `ConcurrentModificationException` ở lần dùng tiếp theo.
- **`ArrayList` không thread-safe.** `Vector` là bản cũ có mọi method `synchronized`, chậm và không còn được khuyên dùng. Cần list dùng chung giữa nhiều thread thì cân nhắc `CopyOnWriteArrayList` (khi đọc nhiều, ghi ít) hoặc tự đồng bộ.
:::

## Tự kiểm tra

<details>
<summary>Thêm 1 triệu phần tử vào new ArrayList&lt;&gt;() thì mảng bên trong được grow khoảng bao nhiêu lần?</summary>

Bắt đầu từ 10 và mỗi lần tăng khoảng 1,5 lần: 10, 15, 22, 33... Cần khoảng 30 lần grow để vượt 1 triệu. Mỗi lần grow copy toàn bộ mảng, nhưng tổng số lần copy vẫn tỉ lệ với n, nên trung bình mỗi `add` vẫn là O(1).
</details>

<details>
<summary>Gọi list.clear() trên ArrayList thì mảng bên trong có bị thu nhỏ lại không?</summary>

Không. `clear()` chỉ gán `null` cho các ô và đặt `size = 0`, capacity giữ nguyên. Muốn giải phóng bộ nhớ thì gọi `trimToSize()` hoặc tạo list mới.
</details>

## Tóm tắt 30 giây

> `ArrayList` là mảng động: truy cập theo chỉ số O(1), thêm vào cuối O(1) khấu hao (đầy thì grow khoảng 1,5 lần), thêm/xóa ở giữa O(n). `LinkedList` là danh sách liên kết đôi: thao tác ở hai đầu O(1) nhưng `get(i)` O(n), tốn bộ nhớ và kém thân thiện với cache CPU. Thực tế mặc định dùng `ArrayList`, còn stack và queue thì dùng `ArrayDeque`. Cẩn thận với `remove(int)` và `remove(Object)` khi làm việc với `List<Integer>`.

## Nguồn tham khảo

- [Jenkov: Java List](https://jenkov.com/tutorials/java-collections/list.html)
