---
title: "Serialization"
description: Chuyển object thành byte với Serializable, ObjectOutputStream và ObjectInputStream, transient, serialVersionUID, constructor không được gọi khi deserialize, lỗ hổng bảo mật, vì sao ngày nay dùng JSON.
tags: [io, interview]
---

## Câu hỏi phỏng vấn thường gặp

- Serialization là gì? Làm sao để một class serialize được?
- `transient` dùng để làm gì?
- `serialVersionUID` là gì? Không khai báo thì sao?
- Tại sao không nên dùng Java serialization cho dữ liệu nhận từ bên ngoài?

## Bản chất

- **Serialization**: chuyển một object (cùng mọi object nó tham chiếu tới) thành **dãy byte**, để lưu vào file, gửi qua mạng, hay đưa vào cache.
- **Deserialization**: dựng lại object từ dãy byte đó.

Trong Java, class phải cài đặt **`Serializable`**. Đây là một **marker interface**: không có method nào, chỉ để đánh dấu "class này cho phép serialize". Nếu một field tham chiếu tới object không `Serializable`, việc serialize sẽ ném `NotSerializableException`.

```java title="SerializationDemo.java"
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.ObjectInputStream;
import java.io.ObjectOutputStream;
import java.io.Serial;
import java.io.Serializable;
import java.util.ArrayList;
import java.util.List;

public class SerializationDemo {
    static class User implements Serializable {
        @Serial
        private static final long serialVersionUID = 1L;   // phiên bản của "định dạng" class

        private final String username;
        private transient String password;                  // transient: KHÔNG được serialize
        private final List<String> roles = new ArrayList<>();
        private static int instances = 0;                   // static: thuộc class, không được serialize

        User(String username, String password) {
            this.username = username;
            this.password = password;
            instances++;
            System.out.println("  constructor được gọi");
        }

        @Override
        public String toString() {
            return username + " / password=" + password + " / roles=" + roles;
        }
    }

    public static void main(String[] args) throws IOException, ClassNotFoundException {
        User user = new User("an", "secret123");
        user.roles.add("ADMIN");

        // Serialize thành byte
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (ObjectOutputStream out = new ObjectOutputStream(bytes)) {
            out.writeObject(user);
        }
        System.out.println("serialize thành " + bytes.size() + " byte");

        // Deserialize: constructor KHÔNG được gọi
        System.out.println("deserialize:");
        try (ObjectInputStream in = new ObjectInputStream(new ByteArrayInputStream(bytes.toByteArray()))) {
            User copy = (User) in.readObject();
            System.out.println("  " + copy);                // password=null vì transient
            System.out.println("  cùng object? " + (copy == user));    // false: object mới hoàn toàn
            System.out.println("  số lần constructor chạy: " + User.instances); // 1
        }
    }
}
```

## Những điểm quan trọng

**`transient`**: field bị bỏ qua khi serialize. Khi deserialize, field đó nhận **giá trị mặc định** (`null`, `0`, `false`). Dùng cho dữ liệu nhạy cảm (mật khẩu), dữ liệu tính lại được (cache), hoặc dữ liệu không serialize được (connection, thread). Field `static` cũng không được serialize, vì nó thuộc về class chứ không thuộc về object.

**Constructor không được gọi**: JVM tạo object trực tiếp từ byte, bỏ qua constructor của class. Mọi kiểm tra hợp lệ trong constructor (ví dụ "tuổi phải dương") đều **bị bỏ qua**. Ngoại lệ: nếu lớp cha **không** `Serializable`, constructor không tham số của lớp cha đó sẽ được gọi.

**`serialVersionUID`**: số phiên bản của class. Khi deserialize, JVM so sánh số này trong dãy byte với số của class hiện tại. Khác nhau thì ném `InvalidClassException`.
- Không khai báo thì JVM **tự tính** từ cấu trúc class (tên, field, method...). Chỉ cần thêm một method là số này thay đổi, và mọi dữ liệu đã lưu trước đó không đọc lại được nữa.
- Vì vậy nên **tự khai báo** (`= 1L`) và chỉ đổi khi thay đổi class theo cách không tương thích.

**Tùy chỉnh**: có thể viết các method private `writeObject`/`readObject` để tự quyết định cách serialize (ví dụ mã hóa trường nhạy cảm, kiểm tra hợp lệ khi đọc), hoặc `readResolve` để giữ singleton không bị nhân bản khi deserialize.

## Vì sao ngày nay ít dùng?

Chính Jenkov cũng nhận xét rằng ngày nay object thường được serialize sang **JSON** hoặc các định dạng khác thay vì dùng serialization của Java. Lý do:

:::caution[Lỗ hổng bảo mật: deserialization]
Deserialize dữ liệu **không tin cậy** là một trong những lỗ hổng nghiêm trọng nhất của Java. Kẻ tấn công gửi một dãy byte được tạo đặc biệt, và trong lúc dựng lại object, chuỗi các method `readObject` của những class có sẵn trên classpath (gọi là "gadget chain") có thể bị lợi dụng để **chạy code tùy ý** trên server. Rất nhiều lỗ hổng lớn (Apache Commons Collections, WebLogic, Jenkins) đến từ đây.

Quy tắc: **không bao giờ dùng `ObjectInputStream` với dữ liệu từ bên ngoài**. Nếu bắt buộc, dùng `ObjectInputFilter` (Java 9) để chỉ cho phép một danh sách class xác định.
:::

Các hạn chế khác:
- **Chỉ Java đọc được**: hệ thống viết bằng ngôn ngữ khác không dùng được dữ liệu này.
- **Gắn chặt với cấu trúc class**: đổi tên field hay package là dữ liệu cũ hỏng.
- **Kích thước lớn và chậm** so với JSON, Protobuf.
- **Bỏ qua constructor**, nên phá vỡ các ràng buộc của class.

| Nhu cầu | Thường dùng |
|---|---|
| API REST, lưu cấu hình | **JSON** (Jackson, xem phần 12) |
| Giao tiếp giữa các service cần hiệu năng cao | Protobuf, Avro |
| Cache (Redis) | JSON hoặc serializer chuyên dụng |

Bạn vẫn nên hiểu `Serializable`, vì nó còn xuất hiện ở nhiều nơi: `HttpSession` của Servlet yêu cầu attribute serialize được (để chia sẻ session giữa các server), một số cấu hình cache, và các class có sẵn như `String`, `ArrayList`, `HashMap` đều `Serializable`.

## Tự kiểm tra

<details>
<summary>Class Order implements Serializable có field Customer customer, nhưng Customer không implements Serializable. Serialize Order thì sao?</summary>

Ném `NotSerializableException` lúc chạy (không phải lúc biên dịch). Cách sửa: cho `Customer` implements `Serializable`, hoặc đánh dấu field `customer` là `transient` nếu không cần lưu.
</details>

<details>
<summary>Lưu object ra file, sau đó thêm một field mới vào class (không khai báo serialVersionUID). Đọc lại file cũ thì sao?</summary>

Ném `InvalidClassException`, vì `serialVersionUID` được tự tính lại và đã khác. Nếu đã khai báo `serialVersionUID` cố định, file cũ đọc được bình thường, và field mới nhận giá trị mặc định.
</details>

## Tóm tắt 30 giây

> Serialization chuyển object thành byte, deserialization dựng lại object từ byte. Class phải implements `Serializable` (marker interface), và mọi field cũng phải serialize được. Field `transient` và `static` không được lưu. Khi deserialize, constructor không chạy. Nên tự khai báo `serialVersionUID` để thay đổi nhỏ không làm hỏng dữ liệu cũ. Không bao giờ deserialize dữ liệu không tin cậy vì có thể bị chạy code từ xa. Ngày nay thường dùng JSON hoặc Protobuf thay thế.

## Nguồn tham khảo

- [Jenkov: Java IO: Serializable](https://jenkov.com/tutorials/java-io/serializable.html)
- [Jenkov: Java IO: ObjectInputStream](https://jenkov.com/tutorials/java-io/objectinputstream.html)
- [Jenkov: Java IO: ObjectOutputStream](https://jenkov.com/tutorials/java-io/objectoutputstream.html)
