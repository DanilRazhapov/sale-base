import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { Alert, FlatList, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { stockStatus, type Category, type Product } from "../../../shared/owner/catalog";
import { dashboardMoney } from "../../../shared/owner/dashboard";
import { useTheme } from "../components/theme";
import { Button, Card, Choices, Feedback, Field, Icon, ReadStatus, Sheet, useAction, useStyles } from "../components/ui";
import { ownerRpc, productImageUrl, productPhoto, uploadPhoto } from "../lib/ownerApi";
import { ownerOrigin, supabase } from "../lib/supabase";

const statusLabels = { empty: "Нет в наличии", critical: "Критично", low: "Мало", normal: "В наличии" };
const units = [{ value: "шт", label: "Штуки" }, { value: "кг", label: "Килограммы" }, { value: "л", label: "Литры" }];
const movementKinds = [{ value: "receipt", label: "Приход" }, { value: "writeoff", label: "Списание" }];
const stockFilters = [{ value: "all", label: "Все" }, { value: "low", label: "Мало или нет" }];

type CatalogProps = {
    storeId: string; products?: Product[]; categories: Category[];
    pending: boolean; error: unknown; refreshing: boolean; refresh: () => void; onChange: () => Promise<void>;
};
type Editor = { kind: "product"; product?: Product } | { kind: "categories" } | { kind: "movement"; product: Product };

export function Catalog({ storeId, products, categories, pending, error, refreshing, refresh, onChange }: CatalogProps) {
    const styles = useStyles();
    const [search, setSearch] = useState("");
    const [filter, setFilter] = useState("all");
    const [editor, setEditor] = useState<Editor | null>(null);
    const categoryNames = new Map(categories.map((category) => [category.id, category.name]));
    const needle = search.trim().toLocaleLowerCase("ru");
    const visible = products?.filter((product) => product.name.toLocaleLowerCase("ru").includes(needle)
        && (filter === "all" || stockStatus(product) !== "normal"));
    const close = () => setEditor(null);

    return <>
        <FlatList style={styles.fill} contentContainerStyle={styles.page} data={visible ?? []}
            keyExtractor={(product) => product.id} keyboardShouldPersistTaps="handled" refreshing={refreshing} onRefresh={refresh}
            ListHeaderComponent={<View style={catalogStyles.header}>
                <Text accessibilityRole="header" style={styles.title}>Товары</Text>
                <View style={catalogStyles.actions}>
                    <Button label="Добавить товар" icon="add" variant="primary" disabled={!products}
                        onPress={() => setEditor({ kind: "product" })} />
                    <Button label="Категории" disabled={!products} onPress={() => setEditor({ kind: "categories" })} />
                </View>
                <Field label="Поиск товара" placeholder="Название товара" value={search} onChangeText={setSearch} />
                <Choices value={filter} options={stockFilters} onChange={setFilter} />
                <ReadStatus label="Загружаем каталог…" pending={pending} error={error} retry={refresh} />
            </View>}
            ListEmptyComponent={products && <Card>
                <Text style={styles.muted}>{products.length ? "Подходящих товаров нет." : "В магазине пока нет товаров."}</Text>
            </Card>}
            renderItem={({ item }) => (
                <ProductCard product={item} category={categoryNames.get(item.category_id ?? -1) ?? "Без категории"}
                    onEdit={() => setEditor({ kind: "product", product: item })}
                    onMovement={() => setEditor({ kind: "movement", product: item })} />
            )}
        />
        {editor?.kind === "product" && <ProductEditor storeId={storeId} initial={editor.product}
            categories={categories} onClose={close} onChange={onChange} />}
        {editor?.kind === "categories" && <CategoryEditor storeId={storeId} categories={categories} onClose={close} onChange={onChange} />}
        {editor?.kind === "movement" && <MovementEditor storeId={storeId} product={editor.product} onClose={close} onChange={onChange} />}
    </>;
}

function ProductCard({ product, category, onEdit, onMovement }: {
    product: Product; category: string; onEdit: () => void; onMovement: () => void;
}) {
    const { colors } = useTheme();
    const styles = useStyles();
    const uri = productImageUrl(product.image_key);
    const [failedImage, setFailedImage] = useState<string | null>(null);
    const price = dashboardMoney(Number(product.price ?? 0));
    const quantity = `${product.stock ?? 0} ${product.unit ?? "шт"}`;
    const status = statusLabels[stockStatus(product)];
    return (
        <View style={[catalogStyles.productCard, { borderColor: colors.line, backgroundColor: colors.paper }]}>
            <Pressable accessibilityRole="button" accessibilityLabel={`${product.name}, ${category}, ${price}`}
                accessibilityHint="Редактировать товар" onPress={onEdit}
                style={({ pressed }) => [styles.inline, catalogStyles.productDetails, pressed && styles.dim]}>
                {uri && uri !== failedImage ? <Image source={{ uri }} style={[catalogStyles.thumbnail, { backgroundColor: colors.canvas }]}
                    onError={() => setFailedImage(uri)} />
                    : <View style={styles.tile}><Icon name="pricetag-outline" size={20} color={colors.onLime} /></View>}
                <View style={styles.grow}>
                    <Text numberOfLines={1} style={styles.label}>{product.name}</Text>
                    <Text numberOfLines={1} style={styles.muted}>{category}</Text>
                </View>
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}
                    style={[styles.label, catalogStyles.price]}>{price}</Text>
                <Icon name="chevron-forward" size={16} color={colors.muted} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={`${product.name}. Остаток ${quantity}. ${status}`}
                accessibilityHint="Открыть приход или списание" onPress={onMovement}
                style={({ pressed }) => [styles.inline, catalogStyles.stockDetails,
                    { borderColor: colors.line, backgroundColor: colors.canvas }, pressed && styles.dim]}>
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}
                    style={[styles.label, styles.grow]}>Остаток · {quantity}</Text>
                <Text numberOfLines={1} style={[styles.muted, catalogStyles.stockStatus]}>{status}</Text>
                <Icon name="swap-horizontal-outline" size={20} color={colors.olive} />
            </Pressable>
        </View>
    );
}

function parseAmount(value: string, scale: number, max: number, label: string, positive = false) {
    const normalized = value.trim().replace(",", ".");
    const amount = Number(normalized);
    if (!new RegExp("^\\d+(?:\\.\\d{1," + scale + "})?$").test(normalized) || amount > max || (positive && amount <= 0)) {
        throw new Error("Проверьте поле «" + label + "». Допустимо знаков после запятой: " + scale + ".");
    }
    return amount;
}

type EditorProps = { storeId: string; onClose: () => void; onChange: () => Promise<void> };

function ProductEditor({ storeId, initial, categories, onClose, onChange }: EditorProps & {
    initial?: Product; categories: Category[];
}) {
    const { colors } = useTheme();
    const styles = useStyles();
    const [current, setCurrent] = useState(initial);
    const [name, setName] = useState(initial?.name ?? "");
    const [category, setCategory] = useState(initial?.category_id ?? 0);
    const [showCategories, setShowCategories] = useState(false);
    const [unit, setUnit] = useState(initial?.unit ?? "шт");
    const [price, setPrice] = useState(initial ? String(initial.price ?? 0) : "");
    const [stock, setStock] = useState(String(initial?.stock ?? 0));
    const [photo, setPhoto] = useState<ImagePicker.ImagePickerAsset | null>(null);
    const action = useAction();
    const categoryLabel = categories.find((item) => item.id === category)?.name ?? "Без категории";
    const preview = photo?.uri ?? productImageUrl(current?.image_key);
    const close = () => { if (!action.busy) onClose(); };

    function save() {
        void action.run(async () => {
            if (!name.trim()) throw new Error("Введите название товара.");
            const saved = await ownerRpc("save_store_product", {
                p_store_id: storeId, p_product_id: current?.id ?? null, p_updated_at: current?.updated_at ?? null,
                p_name: name.trim(), p_category_id: category || null, p_unit: unit,
                p_price: parseAmount(price, 2, 9999999999.99, "Цена"),
                p_stock: parseAmount(stock, 3, 99999999999.999, "Остаток"),
            }) as Product | null;
            if (!saved?.id) throw new Error("Сервис не вернул ID товара. Проверьте каталог перед повторной отправкой.");
            setCurrent(saved);
            try {
                if (photo) await uploadPhoto(storeId, saved.id, photo);
            } catch (error) {
                throw new Error("Товар сохранён. Не удалось загрузить фото. " + (error instanceof Error ? error.message : ""), { cause: error });
            } finally {
                await onChange();
            }
            onClose();
        });
    }

    return <Sheet title={current ? "Редактировать товар" : "Добавить товар"} onClose={close}>
        <Card>
            <Field label="Название" value={name} onChangeText={setName} maxLength={120} editable={!action.busy} />
            <Text style={styles.label}>Категория</Text>
            <Button label={categoryLabel} icon={showCategories ? "chevron-up" : "chevron-down"} disabled={action.busy}
                onPress={() => setShowCategories(!showCategories)} />
            {showCategories && <Choices value={category} options={[{ value: 0, label: "Без категории" },
                ...categories.map((item) => ({ value: item.id, label: item.name }))]}
                onChange={(value) => { setCategory(value); setShowCategories(false); }} />}
            <Text style={styles.label}>Единица измерения</Text>
            <Choices value={unit} options={units} onChange={setUnit} />
            <Field label="Цена за единицу, сом" value={price} onChangeText={setPrice} keyboardType="decimal-pad" editable={!action.busy} />
            <Field label="Остаток" value={stock} onChangeText={setStock} keyboardType="decimal-pad" editable={!action.busy} />
            {preview && <Image source={{ uri: preview }} resizeMode="contain"
                style={[catalogStyles.preview, { backgroundColor: colors.canvas }]} />}
            {ownerOrigin && <Button label={photo ? "Выбрать другое фото" : "Выбрать фото"} icon="image-outline" disabled={action.busy}
                onPress={() => void action.run(async () => {
                    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"] });
                    if (!result.canceled) {
                        productPhoto(result.assets[0]);
                        setPhoto(result.assets[0]);
                    }
                })} />}
            {photo && <Button label="Убрать выбранное фото" disabled={action.busy} onPress={() => setPhoto(null)} />}
            <Feedback error={action.error} />
            <Button label={action.busy ? "Подождите…" : "Сохранить товар"} variant="primary" disabled={action.busy} onPress={save} />
        </Card>
        {current && <Button label="Удалить товар" variant="danger" disabled={action.busy}
            onPress={() => Alert.alert("Удалить товар?", "История операций сохранится.", [
                { text: "Отмена", style: "cancel" },
                { text: "Удалить", style: "destructive", onPress: () => void action.run(async () => {
                    await ownerRpc("remove_store_product", { p_store_id: storeId, p_product_id: current.id });
                    await onChange();
                    onClose();
                }) },
            ])} />}
    </Sheet>;
}

function CategoryEditor({ storeId, categories, onClose, onChange }: EditorProps & { categories: Category[] }) {
    const styles = useStyles();
    const [name, setName] = useState("");
    const action = useAction();
    return <Sheet title="Категории" onClose={() => { if (!action.busy) onClose(); }}>
        <Card>
            <Field label="Название категории" value={name} onChangeText={setName} maxLength={120} editable={!action.busy} />
            <Feedback error={action.error} notice={action.notice} />
            <Button label="Добавить категорию" variant="primary" disabled={action.busy || !name.trim()}
                onPress={() => void action.run(async () => {
                    const { error } = await supabase.from("categories").insert({ store_id: storeId, name: name.trim() });
                    if (error) throw error;
                    setName("");
                    await onChange();
                }, "Категория добавлена.")} />
        </Card>
        {categories.map((item) => <Card key={item.id}>
            <View style={styles.row}>
                <Text style={[styles.label, styles.grow]}>{item.name}</Text>
                <Button label="Удалить" disabled={action.busy} onPress={() => Alert.alert("Удалить категорию «" + item.name + "»?",
                    "Товары останутся без категории.", [
                        { text: "Отмена", style: "cancel" },
                        { text: "Удалить", style: "destructive", onPress: () => void action.run(async () => {
                            await ownerRpc("remove_store_category", { p_store_id: storeId, p_category_id: item.id });
                            await onChange();
                        }, "Категория удалена.") },
                    ])} />
            </View>
        </Card>)}
    </Sheet>;
}

function MovementEditor({ storeId, product, onClose, onChange }: EditorProps & { product: Product }) {
    const styles = useStyles();
    const [kind, setKind] = useState("receipt");
    const [quantity, setQuantity] = useState("1");
    const [note, setNote] = useState("");
    const action = useAction();
    return <Sheet title="Приход или списание" onClose={() => { if (!action.busy) onClose(); }}>
        <Card>
            <Text style={styles.sectionTitle}>{product.name}</Text>
            <Choices value={kind} options={movementKinds} onChange={setKind} />
            <Field label={"Количество, " + (product.unit ?? "шт")} value={quantity} onChangeText={setQuantity}
                keyboardType="decimal-pad" editable={!action.busy} />
            <Field label="Комментарий" value={note} onChangeText={setNote} maxLength={500} editable={!action.busy} />
            <Feedback error={action.error} />
            <Button label={action.busy ? "Проводим операцию…" : "Провести операцию"} variant="primary" disabled={action.busy}
                onPress={() => void action.run(async () => {
                    await ownerRpc("record_store_movement", {
                        p_store_id: storeId, p_product_id: product.id, p_kind: kind,
                        p_quantity: parseAmount(quantity, 3, 99999999999.999, "Количество", true), p_note: note.trim(), p_shift_id: null,
                    });
                    await onChange();
                    onClose();
                })} />
        </Card>
    </Sheet>;
}

const catalogStyles = StyleSheet.create({
    header: { gap: 12 },
    actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    productCard: { height: 110, borderRadius: 15, borderWidth: 1, overflow: "hidden" },
    productDetails: { flex: 1, paddingHorizontal: 10 },
    price: { maxWidth: "48%" },
    stockDetails: { height: 46, paddingHorizontal: 10, borderTopWidth: 1 },
    stockStatus: { flexShrink: 1 },
    thumbnail: { width: 41, height: 41, borderRadius: 12 },
    preview: { width: "100%", height: 180, borderRadius: 12 },
});
