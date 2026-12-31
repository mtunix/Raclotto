import { IngredientModal } from "./IngredientModal";
import type { IngredientForUserDto, IngredientType } from "../../../api/generated/model";

interface AddIngredientModalProps {
    visible: boolean;
    onCancel: () => void;
    onSuccess?: () => void;
    initialType?: IngredientType;
    context?: 'ingredients' | 'sauces';
    kitchen?: IngredientForUserDto[];
}

export function AddIngredientModal(props: AddIngredientModalProps) {
    const { visible, onCancel, onSuccess, initialType, context, kitchen } = props;

    return (
        <IngredientModal
            visible={visible}
            onCancel={onCancel}
            mode="add"
            onSuccess={onSuccess}
            initialType={initialType}
            context={context}
            kitchen={kitchen}
        />
    );
}

