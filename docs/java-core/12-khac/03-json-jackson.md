---
title: "JSON với Jackson"
sidebar_label: JSON với Jackson
description: ObjectMapper đọc và ghi JSON, Jackson ghép field thế nào, TypeReference cho kiểu generic, JsonNode, các annotation hay dùng, java.time, lỗi thuộc tính lạ, vòng lặp vô hạn với entity hai chiều, Jackson trong Spring Boot.
tags: [tools, json, spring, interview]
---

## Câu hỏi phỏng vấn thường gặp

- Spring Boot chuyển object thành JSON trong response như thế nào?
- Jackson dựa vào gì để ghép field JSON với field Java?
- Đọc JSON thành `List<User>` thế nào? Tại sao `readValue(json, List.class)` không cho ra `List<User>`?
- Trả entity JPA có quan hệ hai chiều ra API thì gặp lỗi gì?

## Bản chất: ObjectMapper

**Jackson** là thư viện JSON mặc định của Spring Boot. Khi controller trả về một object, `MappingJackson2HttpMessageConverter` dùng một `ObjectMapper` để chuyển nó thành JSON. Khi nhận `@RequestBody`, nó làm ngược lại.

- **Serialize** (object thành JSON): `mapper.writeValueAsString(obj)`.
- **Deserialize** (JSON thành object): `mapper.readValue(json, User.class)`.

Jackson tìm thuộc tính bằng **reflection** (xem bài [Reflection cơ bản](../10-reflection/01-reflection-co-ban.md)): mặc định dựa vào **getter/setter public** (`getName()` thành `"name"`) và field `public`. Field `private` không có getter thì không được ghi ra. Record được hỗ trợ từ Jackson 2.12, dùng các thành phần của record.

`ObjectMapper` **tốn chi phí khi tạo** (nó lưu cache thông tin của từng class) và **thread-safe sau khi cấu hình xong**. Tạo một lần và dùng chung. Trong Spring, inject `ObjectMapper` đã được Spring Boot cấu hình sẵn thay vì `new ObjectMapper()`.

## Ví dụ

Demo cần các JAR `jackson-databind`, `jackson-core`, `jackson-annotations` và `jackson-datatype-jsr310`.

```java title="JacksonDemo.java"
import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.databind.exc.UnrecognizedPropertyException;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

public class JacksonDemo {
    @JsonInclude(JsonInclude.Include.NON_NULL)            // bỏ các thuộc tính null khỏi JSON
    record UserDto(
            long id,
            @JsonProperty("full_name") String fullName,    // tên trong JSON khác tên trong Java
            @JsonIgnore String password,                   // không bao giờ ghi ra, không đọc vào
            @JsonFormat(pattern = "dd/MM/yyyy") LocalDate birthday,
            String nickname) {}

    public static void main(String[] args) throws Exception {
        // Tạo MỘT lần, dùng chung. Spring Boot đã cấu hình sẵn những điều dưới đây
        ObjectMapper mapper = new ObjectMapper()
                .registerModule(new JavaTimeModule())                        // hỗ trợ LocalDate, Instant...
                .disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);    // ghi ngày dạng chuỗi ISO, không phải mảng số

        // Serialize
        UserDto an = new UserDto(1, "Nguyễn Văn An", "S3cret!", LocalDate.of(2000, 5, 20), null);
        String json = mapper.writeValueAsString(an);
        System.out.println("ghi ra: " + json);

        // Deserialize
        UserDto back = mapper.readValue(json, UserDto.class);
        System.out.println("đọc vào: " + back);

        // Kiểu generic: type erasure làm mất <UserDto>, phải dùng TypeReference
        String arr = "[{\"id\":1,\"full_name\":\"An\"},{\"id\":2,\"full_name\":\"Bình\"}]";
        List<?> raw = mapper.readValue(arr, List.class);
        System.out.println("List.class → phần tử là " + raw.get(0).getClass().getSimpleName());
        List<UserDto> users = mapper.readValue(arr, new TypeReference<List<UserDto>>() {});
        System.out.println("TypeReference → phần tử là " + users.get(0).getClass().getSimpleName() + ": " + users.get(1).fullName());

        // Thuộc tính lạ: ObjectMapper thuần mặc định ném lỗi
        String withExtra = "{\"id\":3,\"full_name\":\"Chi\",\"role\":\"ADMIN\"}";
        try {
            mapper.readValue(withExtra, UserDto.class);
        } catch (UnrecognizedPropertyException e) {
            System.out.println("lỗi thuộc tính lạ: " + e.getPropertyName());
        }
        ObjectMapper lenient = mapper.copy().disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES);
        System.out.println("bỏ qua thuộc tính lạ: " + lenient.readValue(withExtra, UserDto.class));

        // JsonNode: đọc JSON không có class tương ứng (ví dụ response của API bên thứ ba)
        String weather = "{\"city\":\"Hà Nội\",\"current\":{\"temp\":18.5,\"tags\":[\"lạnh\",\"mưa phùn\"]}}";
        JsonNode root = mapper.readTree(weather);
        System.out.println(root.get("city").asText() + ": " + root.at("/current/temp").asDouble() + "°C, " + root.at("/current/tags/1").asText());
        System.out.println("trường không có: path() → \"" + root.path("humidity").asText() + "\", get() → " + root.get("humidity"));

        // Dựng JSON bằng ObjectNode
        ObjectNode error = mapper.createObjectNode().put("code", "USER_NOT_FOUND").put("status", 404);
        error.putArray("details").add("id=99");
        System.out.println(error);

        // Map ↔ object
        Map<?, ?> asMap = mapper.convertValue(an, Map.class);
        System.out.println("convertValue sang Map: " + asMap);
    }
}
```

## Các annotation hay dùng

| Annotation | Tác dụng |
|---|---|
| `@JsonProperty("full_name")` | Đổi tên thuộc tính trong JSON |
| `@JsonIgnore` | Bỏ qua thuộc tính khi đọc và ghi |
| `@JsonIgnoreProperties(ignoreUnknown = true)` | Đặt trên class: bỏ qua thuộc tính lạ trong JSON |
| `@JsonInclude(NON_NULL)` | Không ghi thuộc tính có giá trị `null` |
| `@JsonFormat(pattern = "dd/MM/yyyy")` | Định dạng ngày giờ |
| `@JsonCreator` | Chỉ định constructor hoặc factory method dùng khi đọc JSON |
| `@JsonManagedReference` / `@JsonBackReference` | Cắt vòng lặp của quan hệ hai chiều |

Để đổi cách đặt tên cho **mọi** thuộc tính (camelCase sang snake_case), cấu hình một lần: `spring.jackson.property-naming-strategy=SNAKE_CASE`, thay vì gắn `@JsonProperty` khắp nơi.

:::caution[Bẫy phỏng vấn]
- **`FAIL_ON_UNKNOWN_PROPERTIES`**: `new ObjectMapper()` mặc định **ném lỗi** khi JSON có thuộc tính mà class không có. `ObjectMapper` của **Spring Boot tắt tính năng này**, nên cùng một JSON có thể chạy trong ứng dụng nhưng lỗi trong unit test tự `new ObjectMapper()`.
- **`java.time` cần `JavaTimeModule`**. Không có module, Jackson báo lỗi khi gặp `LocalDate`. Spring Boot đăng ký sẵn.
- **Vòng lặp vô hạn**: entity `Order` có `List<OrderItem>`, mỗi `OrderItem` có lại `Order`. Ghi `Order` ra JSON sẽ đi vòng mãi và ném `StackOverflowError` hoặc `JsonMappingException: Infinite recursion`. Kèm theo đó, lazy loading của Hibernate có thể chạy thêm nhiều câu SQL hoặc ném `LazyInitializationException`. Cách đúng: **không trả entity ra API**, mà chuyển sang DTO.
- **Lộ dữ liệu**: trả entity `User` ra API có thể lộ cả `password`, `role`. Lại thêm một lý do để dùng DTO.
:::

:::tip[Góc senior]
- Jackson 3 đã phát hành (2025) với package mới `tools.jackson`, và Spring Boot 4 chuyển sang dùng Jackson 3. Các khái niệm trong bài vẫn giữ nguyên. Một số khác biệt: `ObjectMapper` (hay `JsonMapper`) được cấu hình qua builder và không đổi được sau khi tạo, exception là unchecked, và hỗ trợ `java.time` có sẵn.
- `get("x")` trả về `null` khi không có trường, còn `path("x")` trả về một node "missing" an toàn, không bao giờ `null`. Dùng `path` hoặc `at("/a/b")` khi đọc JSON lồng nhiều cấp.
:::

## Tự kiểm tra

<details>
<summary>Class có field private String name nhưng không có getter, setter. Jackson ghi ra JSON có "name" không?</summary>

Mặc định thì không: Jackson chỉ thấy getter public và field public. Muốn ghi field private thì thêm `@JsonProperty` lên field, hoặc đổi cấu hình visibility. Với record thì không cần, Jackson dùng các thành phần của record.
</details>

<details>
<summary>Tại sao TypeReference phải viết dạng new TypeReference&lt;List&lt;UserDto&gt;&gt;() kèm một cặp ngoặc nhọn rỗng ở cuối?</summary>

Cặp `{}` tạo một **lớp con vô danh**. Do type erasure, `List<UserDto>` bị xóa thành `List` lúc chạy, nhưng kiểu generic khai báo cho **lớp cha** của một lớp con vẫn được lưu trong file `.class`. Jackson đọc nó bằng reflection (`getGenericSuperclass()`) để biết phần tử là `UserDto` (xem bài [Generics](../04-generics/03-type-erasure.md)).
</details>

## Tóm tắt 30 giây

> Jackson là thư viện JSON mặc định của Spring Boot, với `ObjectMapper` để ghi (`writeValueAsString`) và đọc (`readValue`). Nó tìm thuộc tính bằng reflection, qua getter/setter public và thành phần của record. `ObjectMapper` thread-safe, tạo một lần và dùng chung. Kiểu generic cần `TypeReference`. `JsonNode` dùng cho JSON không có class tương ứng. Các annotation hay dùng: `@JsonProperty`, `@JsonIgnore`, `@JsonInclude`, `@JsonFormat`. `new ObjectMapper()` mặc định ném lỗi khi gặp thuộc tính lạ và cần `JavaTimeModule` cho `java.time`, còn Spring Boot đã cấu hình sẵn cả hai. Đừng trả entity ra API: dễ bị vòng lặp vô hạn và lộ dữ liệu, hãy dùng DTO.

## Nguồn tham khảo

- [Jenkov: Jackson ObjectMapper](https://jenkov.com/tutorials/java-json/jackson-objectmapper.html)
- [Jenkov: Jackson JsonNode](https://jenkov.com/tutorials/java-json/jackson-jsonnode.html)
- [Jenkov: Jackson Annotations](https://jenkov.com/tutorials/java-json/jackson-annotations.html)
