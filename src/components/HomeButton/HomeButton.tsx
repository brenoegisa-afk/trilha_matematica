import { useNavigate, useLocation } from 'react-router-dom';
import styles from './HomeButton.module.css';
import { showsHomeButton } from './showsHomeButton';

export default function HomeButton() {
    const navigate = useNavigate();
    const location = useLocation();

    if (!showsHomeButton(location.pathname)) {
        return null;
    }

    const handleHomeClick = () => {
        // Simple heuristic: if we are in game or arena, ask for confirmation
        const isGameActive = location.pathname.includes('/game') || location.pathname.includes('/arena');

        if (isGameActive) {
            if (window.confirm("Deseja mesmo sair? Sua partida atual não será salva.")) {
                navigate('/hub');
            }
        } else {
            navigate('/hub');
        }
    };

    return (
        <button
            className={styles.homeBtn}
            onClick={handleHomeClick}
            title="Voltar ao Portal"
        >
            🏠
        </button>
    );
}

