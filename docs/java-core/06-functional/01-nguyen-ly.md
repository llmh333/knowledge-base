---
title: Lập trình hàm là gì
sidebar_label: Nguyên lý lập trình hàm
description: Pure function, không có side effect, immutable, hàm là giá trị, khai báo thay vì mệnh lệnh, Java hỗ trợ lập trình hàm tới đâu.
tags: [functional, interview]
---

## Câu hỏi phỏng vấn thường gặp

- Lập trình hàm (functional programming) là gì? Khác lập trình hướng đối tượng thế nào?
- Pure function là gì? Side effect là gì?
- Java có phải ngôn ngữ lập trình hàm không?

## Bản chất: chương trình là sự kết hợp của các hàm

Lập trình hàm coi chương trình là việc **biến đổi dữ liệu qua các hàm**, giống như hàm trong toán học: cùng đầu vào thì luôn cho cùng đầu ra, và không làm gì khác ngoài việc tính ra kết quả.

Các nguyên lý chính:

| Nguyên lý | Nghĩa là |
|---|---|
| **Pure function** (hàm thuần) | Kết quả chỉ phụ thuộc vào tham số, và không có side effect |
| **Không side effect** | Không sửa biến bên ngoài, không ghi file, không in ra màn hình, không sửa tham số được truyền vào |
| **Immutable** | Không sửa dữ liệu, mà tạo dữ liệu mới từ dữ liệu cũ |
| **Hàm là giá trị** (first-class function) | Hàm gán được vào biến, truyền làm tham số, trả về từ hàm khác |
| **Higher-order function** | Hàm nhận hàm khác làm tham số, hoặc trả về một hàm |
| **Khai báo thay vì mệnh lệnh** | Mô tả **muốn gì**, không mô tả từng bước **làm thế nào** |

## Pure function và side effect

```java
// ✅ Pure: chỉ phụ thuộc tham số, không đụng gì bên ngoài
static int add(int a, int b) { return a + b; }

// ❌ Không pure: kết quả phụ thuộc trạng thái bên ngoài (total)
static int total = 0;
static int addToTotal(int x) { total += x; return total; }

// ❌ Không pure: sửa tham số được truyền vào (side effect)
static List<String> addItem(List<String> list, String item) { list.add(item); return list; }

// ✅ Pure: trả về list MỚI, list cũ giữ nguyên
static List<String> withItem(List<String> list, String item) {
    List<String> copy = new ArrayList<>(list);
    copy.add(item);
    return List.copyOf(copy);
}
```

Lợi ích của pure function:
- **Dễ test**: không cần chuẩn bị trạng thái, không cần mock. Truyền vào, so sánh kết quả.
- **Dễ hiểu**: đọc một hàm là đủ, không phải đi tìm ai sửa biến nào.
- **An toàn đa luồng**: không có trạng thái chung thì không có race condition.
- **Cache được**: cùng đầu vào cho cùng đầu ra nên lưu được kết quả (memoization).

Tất nhiên chương trình thật **phải** có side effect: ghi database, gửi email, trả response. Lập trình hàm không loại bỏ side effect, mà **đẩy nó ra rìa**: phần lõi tính toán thì pure, còn side effect gom lại ở vài nơi rõ ràng.

## Mệnh lệnh và khai báo

```java title="DeclarativeDemo.java"
import java.util.ArrayList;
import java.util.List;

public class DeclarativeDemo {
    record Order(String customer, long amount, boolean paid) {}

    public static void main(String[] args) {
        List<Order> orders = List.of(
                new Order("An", 500_000, true),
                new Order("Bình", 120_000, false),
                new Order("Châu", 900_000, true));

        // Mệnh lệnh (imperative): mô tả TỪNG BƯỚC, có biến trung gian bị sửa liên tục
        List<String> result1 = new ArrayList<>();
        for (Order o : orders) {
            if (o.paid() && o.amount() > 300_000) {
                result1.add(o.customer().toUpperCase());
            }
        }

        // Khai báo (declarative): mô tả MUỐN GÌ, không có biến bị sửa
        List<String> result2 = orders.stream()
                .filter(Order::paid)
                .filter(o -> o.amount() > 300_000)
                .map(o -> o.customer().toUpperCase())
                .toList();

        System.out.println(result1);  // [AN, CHÂU]
        System.out.println(result2);  // [AN, CHÂU]
    }
}
```

Cách viết khai báo đọc gần như câu nói: "lấy các đơn đã thanh toán, trên 300 nghìn, lấy tên viết hoa".

## Java hỗ trợ lập trình hàm tới đâu?

Java **không phải** ngôn ngữ lập trình hàm thuần túy như Haskell. Java là ngôn ngữ hướng đối tượng, và từ **Java 8** có thêm các tính năng để viết theo phong cách hàm:

| Tính năng | Có từ | Bài học |
|---|---|---|
| Lambda và method reference | Java 8 | [Lambda và method reference](./02-lambda-method-reference.md) |
| Functional interface (`Function`, `Predicate`...) | Java 8 | [Functional interface](./03-functional-interface.md) |
| Higher-order function | Java 8 | [Higher-order function](./04-higher-order-function.md) |
| Kết hợp hàm (`andThen`, `compose`) | Java 8 | [Functional composition](./05-functional-composition.md) |
| Stream API | Java 8 | [Stream API](./06-stream-api.md) |
| `Optional` | Java 8 | Stream API |
| Record, collection immutable (`List.of`) | Java 9–16 | Giai đoạn 1, 5 |

Một điều cần biết: trong Java, hàm không thực sự là "giá trị" độc lập. Lambda thực chất là một **object** cài đặt một functional interface. Đây là cách Java thêm lập trình hàm mà không phải thay đổi hệ thống kiểu dữ liệu.

:::tip[Góc senior: đệ quy thay cho vòng lặp?]
Jenkov liệt kê "ưu tiên đệ quy thay cho vòng lặp" là một nguyên lý của lập trình hàm. Trong Java nên **cẩn thận**: Java không tối ưu đệ quy đuôi (tail call), nên đệ quy sâu vài nghìn tầng có thể gây `StackOverflowError`. Trong Java, cách viết "hàm" thực tế là dùng Stream, không phải đệ quy.
:::

## Tự kiểm tra

<details>
<summary>Method trả về LocalDateTime.now().getHour() &gt;= 12 có phải pure function không?</summary>

Không. Kết quả phụ thuộc vào thời điểm gọi (trạng thái bên ngoài), không chỉ phụ thuộc tham số. Muốn pure và dễ test thì truyền thời gian vào làm tham số, hoặc truyền vào một `Clock`.
</details>

<details>
<summary>Gọi System.out.println bên trong một hàm có làm hàm đó mất tính pure không?</summary>

Có. In ra màn hình là side effect (thay đổi thế giới bên ngoài). Hàm vẫn chạy đúng, nhưng không còn là pure function theo định nghĩa.
</details>

## Tóm tắt 30 giây

> Lập trình hàm xây chương trình từ các pure function: kết quả chỉ phụ thuộc tham số và không có side effect. Dữ liệu là immutable, hàm được truyền đi như giá trị, và code mô tả "muốn gì" thay vì "làm từng bước thế nào". Lợi ích là dễ test, dễ hiểu và an toàn đa luồng. Java là ngôn ngữ hướng đối tượng, nhưng từ Java 8 hỗ trợ phong cách hàm qua lambda, functional interface và Stream API.

## Nguồn tham khảo

- [Jenkov: Java Functional Programming](https://jenkov.com/tutorials/java-functional-programming/index.html)
