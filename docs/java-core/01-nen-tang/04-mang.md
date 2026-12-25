---
title: Mảng (Array)
sidebar_label: Mảng
description: Mảng trong bộ nhớ, kích thước cố định, mảng nhiều chiều, lớp tiện ích Arrays, copy nông, so sánh mảng.
tags: [java-core, interview]
---

## Câu hỏi phỏng vấn thường gặp

- Mảng trong Java là kiểu nguyên thủy hay object?
- Tại sao mảng không thay đổi kích thước được? Khi nào dùng mảng, khi nào dùng `ArrayList`?
- `Arrays.copyOf` copy sâu hay nông?
- So sánh hai mảng thế nào cho đúng?

## Bản chất: mảng là object nằm trên heap

Mảng là **object**, kể cả mảng `int[]`. Biến mảng chỉ giữ địa chỉ, còn các phần tử nằm **liền nhau** trên heap. Nhờ nằm liền nhau, truy cập phần tử thứ `i` chỉ cần tính `địa chỉ đầu + i × kích thước phần tử`, nên luôn là **O(1)**.

Cũng vì nằm liền nhau nên **kích thước mảng cố định** sau khi tạo. Muốn "thêm phần tử" thì phải tạo mảng mới lớn hơn rồi copy sang. `ArrayList` làm chính xác việc đó ở bên trong.

```java title="ArrayBasicsDemo.java"
import java.util.Arrays;

public class ArrayBasicsDemo {
    public static void main(String[] args) {
        int[] scores = new int[3];          // phần tử có giá trị mặc định: 0
        String[] names = {"An", "Bình"};    // array literal
        System.out.println(Arrays.toString(scores)); // [0, 0, 0]
        System.out.println(names.length);   // length là field, không phải method

        // In thẳng mảng chỉ ra kiểu + hash, không ra nội dung
        System.out.println(scores);          // ví dụ: [I@1b6d3586

        // Mảng 2 chiều thực chất là "mảng của các mảng", các hàng có thể dài ngắn khác nhau
        int[][] jagged = new int[2][];
        jagged[0] = new int[]{1, 2, 3};
        jagged[1] = new int[]{4};
        System.out.println(Arrays.deepToString(jagged)); // [[1, 2, 3], [4]]

        try {
            int x = scores[3];
        } catch (ArrayIndexOutOfBoundsException e) {
            System.out.println("Lỗi: " + e.getMessage());
        }
    }
}
```

## Lớp tiện ích `java.util.Arrays`

| Hàm | Công dụng |
|---|---|
| `Arrays.toString(arr)` / `deepToString` | In nội dung mảng 1 chiều / nhiều chiều |
| `Arrays.sort(arr)` | Sắp xếp. Với primitive dùng Dual-Pivot Quicksort, với object dùng TimSort (ổn định) |
| `Arrays.binarySearch(arr, key)` | Tìm nhị phân, **mảng phải được sắp xếp trước** |
| `Arrays.copyOf` / `copyOfRange` | Tạo mảng mới và copy phần tử sang |
| `Arrays.fill(arr, value)` | Gán cùng một giá trị cho mọi phần tử |
| `Arrays.equals` / `deepEquals` | So sánh nội dung hai mảng |
| `Arrays.asList(...)` | Tạo `List` có kích thước cố định, "bọc" quanh mảng |
| `Arrays.stream(arr)` | Tạo Stream từ mảng |

## Copy nông và so sánh mảng

```java title="ArrayCopyDemo.java"
import java.util.Arrays;
import java.util.List;

public class ArrayCopyDemo {
    public static void main(String[] args) {
        int[] a = {1, 2, 3};
        int[] b = {1, 2, 3};
        System.out.println(a == b);              // false: hai object khác nhau
        System.out.println(a.equals(b));         // false: mảng không override equals
        System.out.println(Arrays.equals(a, b)); // true: so sánh nội dung

        // Copy NÔNG: mảng mới, nhưng phần tử là object thì vẫn dùng chung object
        StringBuilder[] original = {new StringBuilder("x")};
        StringBuilder[] copy = Arrays.copyOf(original, original.length);
        copy[0].append("y");
        System.out.println(original[0]);         // "xy": bị ảnh hưởng theo

        // Arrays.asList: kích thước cố định, ghi xuyên xuống mảng gốc
        String[] arr = {"a", "b"};
        List<String> list = Arrays.asList(arr);
        list.set(0, "z");
        System.out.println(arr[0]);              // "z"
        try {
            list.add("c");
        } catch (UnsupportedOperationException e) {
            System.out.println("Không add được vào Arrays.asList");
        }
    }
}
```

:::caution[Bẫy phỏng vấn]
- **`a.equals(b)` với mảng là so sánh địa chỉ.** Phải dùng `Arrays.equals`, hoặc `Arrays.deepEquals` cho mảng nhiều chiều.
- **`Arrays.asList` trả về list cố định kích thước**: `add`/`remove` ném `UnsupportedOperationException`. Cần list thay đổi được thì dùng `new ArrayList<>(Arrays.asList(...))`.
- **`Arrays.asList(new int[]{1, 2})` cho ra `List<int[]>` chỉ có 1 phần tử**, không phải list gồm 2 số, vì generics không nhận kiểu nguyên thủy.
- **Mảng là covariant**: `Object[] objs = new String[1]; objs[0] = 1;` biên dịch được nhưng chạy thì ném `ArrayStoreException`. Generics thì không cho phép điều này ngay lúc biên dịch.
:::

## Mảng hay `ArrayList`?

| | Mảng | `ArrayList` |
|---|---|---|
| Kích thước | Cố định | Tự động tăng |
| Chứa primitive | Có (`int[]`, không boxing) | Không (phải dùng `Integer`) |
| Hiệu năng | Nhanh nhất, ít tốn bộ nhớ nhất | Tốn thêm chi phí boxing và object bọc ngoài |
| Tiện ích | Ít | Nhiều (`add`, `remove`, `contains`, stream...) |

Trong code nghiệp vụ, mặc định dùng `List`. Dùng mảng khi kích thước biết trước và cần hiệu năng cao (xử lý số liệu lớn, buffer IO), hoặc khi API yêu cầu.

## Tự kiểm tra

<details>
<summary>int[] arr = new int[5]; thì arr[0] bằng bao nhiêu? String[] s = new String[5]; thì s[0] là gì?</summary>

`arr[0]` là `0`, `s[0]` là `null`. Phần tử mảng luôn được gán giá trị mặc định giống như field.
</details>

<details>
<summary>Truyền mảng vào một method, trong method gán arr[0] = 99, bên ngoài có thấy thay đổi không?</summary>

Có. Java truyền tham trị, nhưng giá trị được truyền là **địa chỉ** của mảng. Method và bên gọi cùng trỏ tới một object mảng, nên sửa phần tử thì cả hai đều thấy. Còn nếu trong method gán `arr = new int[3]` thì bên ngoài không bị ảnh hưởng.
</details>

## Tóm tắt 30 giây

> Mảng là object có kích thước cố định, các phần tử nằm liền nhau trên heap nên truy cập theo chỉ số là O(1). Không so sánh mảng bằng `==` hay `equals` mà dùng `Arrays.equals`. `Arrays.copyOf` chỉ copy nông. `Arrays.asList` trả về list cố định kích thước và ghi xuyên xuống mảng gốc.

## Nguồn tham khảo

- [Jenkov: Java Arrays](https://jenkov.com/tutorials/java/arrays.html)
