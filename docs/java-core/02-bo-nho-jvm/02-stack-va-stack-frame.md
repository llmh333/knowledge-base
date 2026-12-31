---
title: Stack và stack frame
sidebar_label: Stack và stack frame
description: Stack frame gồm những gì, vòng đời của một lời gọi method, StackOverflowError và -Xss, vì sao biến cục bộ thread-safe, liên hệ với pass-by-value.
tags: [jvm, memory, interview]
---

## Câu hỏi phỏng vấn thường gặp

- Mỗi lần gọi method, JVM làm gì với bộ nhớ? Stack frame chứa những gì?
- `StackOverflowError` do đâu? Xử lý thế nào?
- Tại sao biến cục bộ luôn an toàn trong đa luồng?
- Kích thước stack chỉnh bằng gì? Tăng lên có phải cách chữa tốt không?

## Bản chất: mỗi lần gọi method là một frame

Mỗi thread có một **stack**. Mỗi khi gọi một method, JVM đẩy (push) một **stack frame** mới lên đỉnh stack. Khi method kết thúc, dù trả về bình thường hay ném exception, frame đó bị lấy ra (pop) và bỏ đi.

```java title="StackFrameDemo.java"
public class StackFrameDemo {
    static int square(int x) {
        int result = x * x;                       // biến cục bộ của frame square
        printFrames();
        return result;
    }

    static int sumOfSquares(int a, int b) {
        int sa = square(a);                       // frame sumOfSquares đang chờ
        int sb = square(b);
        return sa + sb;
    }

    static void printFrames() {
        System.out.println("Stack lúc này (frame trên cùng ở đầu):");
        StackWalker.getInstance().forEach(f ->
                System.out.println("  " + f.getMethodName() + "  (dòng " + f.getLineNumber() + ")"));
    }

    // Java luôn truyền bản sao của giá trị. Với object, giá trị đó là địa chỉ.
    static void reassign(StringBuilder sb) {
        sb = new StringBuilder("object mới");     // chỉ đổi bản sao địa chỉ trong frame này
    }

    static void mutate(StringBuilder sb) {
        sb.append("!");                           // đi theo địa chỉ, sửa object thật trên heap
    }

    public static void main(String[] args) {
        System.out.println("Kết quả: " + sumOfSquares(3, 4));

        StringBuilder text = new StringBuilder("xin chào");
        reassign(text);
        System.out.println(text);                 // xin chào
        mutate(text);
        System.out.println(text);                 // xin chào!
    }
}
```

Lần gọi `square` đầu tiên in ra:

```text
Stack lúc này (frame trên cùng ở đầu):
  printFrames  (dòng 16)
  square  (dòng 4)
  sumOfSquares  (dòng 9)
  main  (dòng 30)
```

Khi chạy bằng `java StackFrameDemo.java`, bạn sẽ thấy thêm vài dòng `execute`, `run`, `main` ở cuối. Đó là các frame của chính trình chạy file nguồn. Nếu biên dịch bằng `javac` rồi chạy `java StackFrameDemo`, stack kết thúc ở `main`.

```mermaid
flowchart TB
  subgraph Stack["Stack của thread main (đáy ở dưới, đỉnh ở trên)"]
    direction TB
    F4["printFrames()"]
    F3["square(x = 3)<br/>result = 9"]
    F2["sumOfSquares(a = 3, b = 4)<br/>sa, sb"]
    F1["main(args)"]
    F4 --- F3 --- F2 --- F1
  end
```

Frame ở đỉnh là method **đang chạy**. Các frame bên dưới đang **chờ** method ở trên trả về. Đây cũng chính là nội dung của **stack trace** bạn đọc khi có exception: nó liệt kê các frame từ đỉnh xuống đáy (xem bài [Exception](../04-exception/01-try-catch-finally.md)).

## Bên trong một frame

Mỗi frame gồm ba phần:

| Phần | Chứa gì |
|---|---|
| **Mảng biến cục bộ** (local variable array) | `this` (với method instance), các tham số, rồi các biến cục bộ. Mỗi ô giữ một giá trị nguyên thủy hoặc một địa chỉ |
| **Operand stack** | Ngăn xếp nhỏ để tính toán trung gian: các lệnh bytecode lấy toán hạng từ đây và đẩy kết quả vào đây |
| **Frame data** | Liên kết tới constant pool của class, địa chỉ để quay về, bảng exception của method |

Kích thước của hai phần đầu được trình biên dịch tính sẵn. Bytecode thật của `square` (xem bằng `javap -c -v`):

```text
static int square(int);
  stack=2, locals=2, args_size=1
     0: iload_0      // đẩy x lên operand stack
     1: iload_0      // đẩy x lần nữa
     2: imul         // lấy hai số trên cùng, nhân, đẩy kết quả
     3: istore_1     // lấy kết quả, cất vào biến cục bộ số 1 (result)
     4: iload_1      // đẩy result lên
     5: ireturn      // trả giá trị trên cùng về cho frame bên dưới
```

`locals=2` là hai ô biến cục bộ (`x` và `result`), `stack=2` là operand stack cần tối đa 2 ô. Vì kích thước frame biết trước khi biên dịch, việc cấp phát frame cực nhanh: chỉ là dịch con trỏ stack.

## Tại sao biến cục bộ luôn thread-safe

Mỗi thread có stack riêng, và các frame chỉ thuộc về thread đó. Không thread nào nhìn được biến cục bộ của thread khác, nên không có race condition trên chúng.

Nhưng chỉ **biến** là riêng. Nếu biến cục bộ là **tham chiếu tới object dùng chung** (lấy từ field, từ tham số, hoặc đã được đưa cho thread khác), thì object đó vẫn nằm trên heap và vẫn có thể bị tranh chấp. Đây là lý do `StringBuilder` tạo ngay trong method thì an toàn, còn `StringBuilder` lấy từ một field chung thì không.

## Liên hệ với pass-by-value

Khi gọi method, JVM **sao chép giá trị các đối số vào mảng biến cục bộ của frame mới**. Với kiểu nguyên thủy, giá trị là chính con số. Với object, giá trị là **địa chỉ**. Đây chính là lý do Java luôn truyền tham trị (xem bài [Class và Object](../01-nen-tang/07-class-object.md)):

- `reassign(text)` gán lại biến `sb` trong frame của nó, chỉ đổi bản sao địa chỉ, nên `text` bên ngoài không đổi. Frame bị pop là mọi thứ biến mất.
- `mutate(text)` đi theo địa chỉ tới object trên heap rồi sửa nó, nên `text` bên ngoài **thấy được** thay đổi.

## StackOverflowError

Stack có kích thước giới hạn. Gọi lồng nhau quá sâu thì hết chỗ cho frame mới và JVM ném `StackOverflowError`.

```java title="StackDepthDemo.java"
public class StackDepthDemo {
    static int depth = 0;

    static void recurse() {
        depth++;
        recurse();               // không có điều kiện dừng
    }

    public static void main(String[] args) {
        try {
            recurse();
        } catch (StackOverflowError e) {
            System.out.println("StackOverflowError sau khoảng " + depth + " lời gọi lồng nhau");
        }
        // Thread vẫn sống: StackOverflowError chỉ làm hỏng lời gọi đang chạy, không làm chết JVM
        System.out.println("main vẫn chạy tiếp");
    }
}
```

Chạy với các kích thước stack khác nhau (`-Xss` đặt kích thước stack của mỗi thread):

| Lệnh | Độ sâu đạt được (trên máy thử) |
|---|---|
| `java -Xss256k StackDepthDemo.java` | khoảng 2.400 |
| `java StackDepthDemo.java` (mặc định) | khoảng 22.000 |
| `java -Xss4m StackDepthDemo.java` | khoảng 226.000 |

Độ sâu tăng gần như tỷ lệ với `-Xss`, nhưng con số cụ thể phụ thuộc vào máy, vào số biến cục bộ của method, và vào việc method đã được JIT biên dịch hay chưa. Đừng coi những con số này là hằng số.

### Nguyên nhân thường gặp

1. **Đệ quy thiếu điều kiện dừng** hoặc điều kiện không bao giờ đạt được.
2. **Đệ quy hợp lệ nhưng quá sâu**: duyệt danh sách liên kết hay cây lệch có hàng trăm nghìn phần tử.
3. **Vòng lặp gọi gián tiếp**: `toString()` hoặc `hashCode()` của hai object tham chiếu hai chiều gọi nhau mãi. Ví dụ điển hình là hai entity `Order` và `Customer` trỏ vào nhau, mỗi bên có `toString()` sinh tự động in cả bên kia.

### Cách xử lý

- Sửa **điều kiện dừng** trước tiên.
- Với đệ quy sâu có chủ đích, **chuyển sang vòng lặp** kèm một `Deque` làm stack tự quản, vì dữ liệu của `Deque` nằm trên heap nên không bị giới hạn bởi `-Xss`. Java không tối ưu tail call, nên viết đệ quy đuôi cũng không giúp.
- Cắt vòng tham chiếu trong `toString()`/`hashCode()` (không in lại đối tượng cha).
- Tăng `-Xss` chỉ là **chữa triệu chứng**. Nếu đệ quy vô hạn thì stack lớn đến đâu cũng hết.

:::caution[Bẫy phỏng vấn]
- **`StackOverflowError` là `Error`, không phải `Exception`.** Về kỹ thuật bắt được (như trong demo), nhưng không nên coi đó là cách xử lý. Sau khi bắt, chương trình thường ở trạng thái không đáng tin.
- **Nó không làm JVM chết**, chỉ thread gặp lỗi bị ảnh hưởng. Ví dụ trên cho thấy `main` vẫn chạy tiếp.
- **Hết stack khác hết heap.** Gặp `StackOverflowError` là đệ quy quá sâu. Gặp `OutOfMemoryError: Java heap space` là quá nhiều object. Hai lỗi, hai vùng nhớ, hai cách chữa khác nhau.
:::

## Stack và số lượng thread

Mỗi thread được dành sẵn một vùng stack (mặc định khoảng 1 MB). Khoảng đó chỉ được **dành chỗ** trong không gian địa chỉ, và hệ điều hành cấp RAM thật dần khi stack dùng đến. Nhưng 10.000 thread vẫn nghĩa là hàng chục GB không gian địa chỉ bị đặt trước, và khi hệ điều hành không tạo thêm được thì bạn gặp `OutOfMemoryError: unable to create native thread`.

Đây là một lý do Java 21 có **virtual thread**: stack của virtual thread được lưu dưới dạng object **trên heap** và chỉ lớn lên khi cần, nên tạo hàng triệu thread vẫn được.

## Tự kiểm tra

<details>
<summary>Stack frame gồm những phần nào? Khi nào frame được tạo và bị hủy?</summary>

Gồm mảng biến cục bộ (`this`, tham số, biến cục bộ), operand stack và dữ liệu frame (liên kết constant pool, địa chỉ quay về, bảng exception). Frame được push khi gọi method và bị pop khi method kết thúc, dù trả về bình thường hay do exception.
</details>

<details>
<summary>Biến cục bộ thread-safe, vậy một `ArrayList` tạo ngay trong method có luôn an toàn không?</summary>

Biến `list` (địa chỉ) là riêng của thread. Object `ArrayList` trên heap chỉ an toàn nếu **không bị đưa ra ngoài** cho thread khác. Nếu bạn truyền `list` vào một task chạy ở thread pool rồi cả hai cùng sửa, thì vẫn có race condition.
</details>

<details>
<summary>Làm sao duyệt một cây rất sâu mà không bị StackOverflowError?</summary>

Thay đệ quy bằng vòng lặp với một `Deque` tự quản. Dữ liệu của `Deque` nằm trên heap nên chỉ giới hạn bởi `-Xmx`, không bị giới hạn bởi `-Xss`.
</details>

<details>
<summary>Tại sao tăng -Xss không phải giải pháp cho đệ quy vô hạn?</summary>

Đệ quy vô hạn sẽ dùng hết stack dù lớn đến đâu, chỉ muộn hơn. Ngoài ra `-Xss` áp dụng cho **mọi thread**, nên tăng nó làm mỗi thread đặt trước nhiều không gian hơn.
</details>

## Tóm tắt 30 giây

> Mỗi thread có một stack, mỗi lần gọi method đẩy lên một stack frame chứa biến cục bộ, tham số và operand stack, và bị lấy ra khi method kết thúc. Vì stack riêng của thread nên biến cục bộ thread-safe, nhưng object mà biến trỏ tới vẫn nằm trên heap. Tham số được sao chép vào frame mới, đó là lý do Java truyền tham trị. Gọi lồng quá sâu làm `StackOverflowError`, cách chữa là sửa điều kiện dừng hoặc chuyển sang vòng lặp, chứ không phải chỉ tăng `-Xss`.

## Nguồn tham khảo

- [Java Virtual Machine Specification SE 21, mục 2.6: Frames](https://docs.oracle.com/javase/specs/jvms/se21/html/jvms-2.html#jvms-2.6)
