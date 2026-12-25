---
title: Tính trừu tượng (Abstraction)
sidebar_label: Trừu tượng
description: Trừu tượng là chỉ cho thấy cái cần thiết. Abstract class, interface, Template Method pattern.
tags: [oop, interview]
---

## Câu hỏi phỏng vấn thường gặp

- Tính trừu tượng là gì? Khác đóng gói thế nào?
- Java hiện thực tính trừu tượng bằng những cách nào?
- Abstract class có constructor không? Có tạo object được không?

## Bản chất: chỉ cho thấy cái cần thiết

Trừu tượng là **tập trung vào "làm được gì"** và **bỏ qua "làm như thế nào"**. Bạn lái xe chỉ cần biết vô lăng, chân ga, chân phanh, mà không cần biết hệ thống phun xăng hoạt động ra sao.

Trong code, trừu tượng là việc định nghĩa một **hợp đồng** (method nào, nhận gì, trả gì) và tách nó khỏi phần cài đặt. Người dùng chỉ phụ thuộc vào hợp đồng.

```java
// Code gọi chỉ cần biết hợp đồng này
public interface NotificationSender {
    void send(String to, String message);
}
// Gửi bằng email, SMS hay Telegram là chi tiết cài đặt, bên gọi không cần quan tâm
```

Java có hai công cụ để trừu tượng hóa: **interface** và **abstract class**.

## Abstract class

- Khai báo bằng `abstract class`. **Không tạo object trực tiếp được** bằng `new`.
- Có thể có **method trừu tượng** (chỉ có khai báo, không có thân) lẫn method bình thường, field và **constructor**. Constructor được lớp con gọi qua `super(...)` để khởi tạo phần dữ liệu chung.
- Lớp con không trừu tượng **bắt buộc** phải cài đặt mọi method trừu tượng.

### Template Method pattern

Ứng dụng kinh điển của abstract class: lớp cha cố định **khung các bước** của một thuật toán, còn lớp con chỉ điền vào những bước khác nhau.

```java title="TemplateMethodDemo.java"
import java.util.List;

public class TemplateMethodDemo {
    static abstract class ReportExporter {
        // Template method: final để lớp con không làm hỏng thứ tự các bước
        public final String export(List<String> rows) {
            StringBuilder sb = new StringBuilder();
            sb.append(header());
            for (String row : rows) {
                sb.append(formatRow(row));
            }
            sb.append(footer());
            return sb.toString();
        }

        protected abstract String formatRow(String row); // bước bắt buộc lớp con cài đặt
        protected String header() { return ""; }         // bước có cài đặt mặc định, lớp con override nếu cần
        protected String footer() { return ""; }
    }

    static class CsvExporter extends ReportExporter {
        @Override protected String header() { return "name\n"; }
        @Override protected String formatRow(String row) { return row + "\n"; }
    }

    static class HtmlExporter extends ReportExporter {
        @Override protected String header() { return "<ul>"; }
        @Override protected String formatRow(String row) { return "<li>" + row + "</li>"; }
        @Override protected String footer() { return "</ul>"; }
    }

    public static void main(String[] args) {
        List<String> rows = List.of("An", "Bình");
        System.out.print(new CsvExporter().export(rows));
        System.out.println(new HtmlExporter().export(rows));
    }
}
```

Bạn gặp Template Method hằng ngày trong Spring: `JdbcTemplate` lo việc mở connection, xử lý exception và đóng tài nguyên, bạn chỉ viết phần map từng dòng kết quả.

## Interface

- Định nghĩa **hợp đồng**: những gì một class **làm được**.
- Một class cài đặt được **nhiều** interface.
- Từ Java 8 có `default` method (có thân) và `static` method. Từ Java 9 có thêm `private` method.
- Field trong interface luôn là `public static final`, tức là hằng số.

## Trừu tượng và đóng gói

Hai khái niệm này rất hay bị nhầm lẫn:

| | Trừu tượng | Đóng gói |
|---|---|---|
| Câu hỏi | Cho bên ngoài **thấy** gì? | **Giấu** gì và bảo vệ thế nào? |
| Mục tiêu | Giảm độ phức tạp, tách hợp đồng khỏi cài đặt | Giữ dữ liệu hợp lệ, giấu chi tiết bên trong |
| Công cụ | Interface, abstract class | Access modifier, method có kiểm tra |
| Ở mức | Thiết kế | Cài đặt |

## Bẫy thường gặp

:::caution[Bẫy phỏng vấn]
- **Abstract class có constructor không?** Có. Không gọi trực tiếp bằng `new` được, nhưng lớp con gọi nó qua `super(...)`.
- **Abstract class có thể không có method trừu tượng nào không?** Có. Đánh dấu `abstract` chỉ để ngăn tạo object trực tiếp.
- **Method `abstract` có thể là `private`, `static` hay `final` không?** Không. Ba loại này đều không thể bị override, mà method trừu tượng thì bắt buộc phải được lớp con override.
:::

## Tự kiểm tra

<details>
<summary>Viết new ReportExporter() rồi mở ngoặc nhọn cài đặt formatRow ngay tại chỗ có hợp lệ không?</summary>

Có. Đó là tạo một **anonymous class** kế thừa abstract class và cài đặt các method trừu tượng ngay tại chỗ. Object được tạo ra thuộc anonymous class đó, không phải object của chính abstract class.
</details>

<details>
<summary>Tại sao template method thường được khai báo final?</summary>

Để lớp con không thể override và làm thay đổi thứ tự các bước, hay bỏ qua bước bắt buộc. Lớp con chỉ được tùy biến ở những điểm mà lớp cha cho phép (các method `abstract` hoặc `protected`).
</details>

## Tóm tắt 30 giây

> Trừu tượng là chỉ cho thấy cái cần thiết, tách hợp đồng ("làm được gì") khỏi cài đặt ("làm thế nào"). Java dùng interface để định nghĩa hợp đồng, và abstract class để dùng chung code và trạng thái giữa các lớp con, điển hình là Template Method pattern. Abstract class không tạo object trực tiếp được nhưng vẫn có constructor. Trừu tượng là chọn cái để lộ ra, còn đóng gói là bảo vệ cái được giấu đi.

## Nguồn tham khảo

- [Jenkov: Java Abstract Classes](https://jenkov.com/tutorials/java/abstract-classes.html)
- [Jenkov: Java Interfaces](https://jenkov.com/tutorials/java/interfaces.html)
